import React, { useState, useRef, useMemo } from 'react';
import { TrendingUp, TrendingDown, Target, Brain, Camera, Plus, AlertCircle, Loader2, Settings, RefreshCw, Trophy, ShieldAlert, History as HistoryIcon, Calendar } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { AppState, GameRecord, PredictionResult, SessionSummary } from '../types';
import { analyzeScreenshot, getStrategyRecommendation } from '../services/gemini';

interface DashboardProps {
  state: AppState;
  onAddRecord: (record: GameRecord) => void;
  onUpdateState: (updates: Partial<AppState>) => void;
}

const MULTIPLIERS: Record<number, number> = {
  1: 1.06,
  2: 1.22,
  3: 1.40,
  4: 1.62,
  5: 1.89,
  6: 2.23,
  7: 2.64,
  8: 3.17,
  9: 3.81,
  10: 4.57
};

export default function Dashboard({ state, onAddRecord, onUpdateState }: DashboardProps) {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [prediction, setPrediction] = useState<PredictionResult | null>(null);
  const [strategy, setStrategy] = useState<{ nextBet: number; targetMultiplier: number; advice: string } | null>(null);
  const [selectedStars, setSelectedStars] = useState(3);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Calculate consecutive losses and total amount lost from history
  const lossStats = useMemo(() => {
    let count = 0;
    let totalAmount = 0;
    for (const record of state.history) {
      if (record.type === 'lose') {
        count++;
        totalAmount += record.amount;
      } else {
        break;
      }
    }
    return { count, totalAmount };
  }, [state.history]);

  const consecutiveLosses = lossStats.count;
  const totalLostAmount = lossStats.totalAmount;
  
  // Martingale calculation: baseBet * (factor ^ losses)
  const currentMartingaleBet = Math.round(state.baseBet * Math.pow(state.martingaleFactor, consecutiveLosses));

  const handleQuickLog = (type: 'win' | 'lose') => {
    const amount = currentMartingaleBet;
    const multiplier = type === 'win' ? MULTIPLIERS[selectedStars] : 1.0;
    const profit = type === 'win' ? Math.floor((amount * multiplier) - amount) : 0;

    onAddRecord({
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      type,
      amount,
      profit,
      stars: type === 'win' ? selectedStars : 0,
      multiplier,
      mines: 3
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsAnalyzing(true);
    const reader = new FileReader();
    reader.onload = async (event) => {
      const base64 = event.target?.result as string;
      const result = await analyzeScreenshot(base64, state.customApiKey);
      setPrediction(result);
      setIsAnalyzing(false);
    };
    reader.readAsDataURL(file);
  };

  const handleGetStrategy = async () => {
    setIsAnalyzing(true);
    const result = await getStrategyRecommendation(state.history, state.realBalance, state.customApiKey);
    setStrategy(result);
    setIsAnalyzing(false);
  };

  const currentSessionProfit = (state.history || [])
    .reduce((acc, h) => acc + (h.type === 'win' ? h.profit : -h.amount), 0);

  const isSessionGoalReached = currentSessionProfit >= state.sessionGoal;

  const winRate = state.history.length > 0 
    ? ((state.history.filter(h => h.type === 'win').length / state.history.length) * 100).toFixed(1)
    : '0.0';

  // Recovery Analysis
  const potentialGain = Math.floor(currentMartingaleBet * MULTIPLIERS[selectedStars]) - currentMartingaleBet;
  const recoveryNet = potentialGain - totalLostAmount;

  const totalProfitSinceReset = state.realBalance - state.initialRealBalance;
  const isDailyGoalReached = totalProfitSinceReset >= 3000;
  const isStopLossReached = totalLostAmount >= state.stopLoss;
  const isTurnLimitReached = (state.turnsToday || 0) >= 30;
  const isBlocked = isSessionGoalReached || isDailyGoalReached || isStopLossReached || isTurnLimitReached;

  const handleResetSession = () => {
    const summary: SessionSummary = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: Date.now(),
      profit: currentSessionProfit,
      endReason: isStopLossReached ? 'stop-loss' : isSessionGoalReached ? 'goal' : 'manual',
      turns: state.history.length
    };

    onUpdateState({
      history: [],
      turnsToday: isTurnLimitReached ? 0 : state.turnsToday, 
      realBalance: state.realBalance, // Keep balance as requested
      sessionsCompleted: isSessionGoalReached ? state.sessionsCompleted + 1 : state.sessionsCompleted,
      sessionHistory: [...(state.sessionHistory || []), summary]
    });
  };

  const handleFullReset = () => {
    if (confirm('Voulez-vous vraiment réinitialiser tout le jeu ? Votre solde reviendra à 50 000 F.')) {
      onUpdateState({
        history: [],
        sessionHistory: [],
        turnsToday: 0,
        realBalance: 50000,
        initialRealBalance: 50000,
        sessionsCompleted: 0,
        virtualBalance: 100000
      });
    }
  };

  return (
    <div className="space-y-6 relative">
      {/* Modal Notification */}
      <AnimatePresence>
        {isBlocked && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] flex items-center justify-center p-6 backdrop-blur-xl bg-black/80"
          >
            {/* Background Glow for Success */}
            {!isStopLossReached && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.5 }}
                animate={{ opacity: 1, scale: 1.5 }}
                className="absolute w-64 h-64 bg-emerald-500/20 rounded-full blur-[100px]"
              />
            )}
            
            <motion.div 
              initial={{ scale: 0.8, y: 40, rotateX: 15 }}
              animate={{ scale: 1, y: 0, rotateX: 0 }}
              className="relative bg-[#141828] border border-white/10 rounded-[2.5rem] p-10 max-w-sm w-full text-center shadow-[0_32px_64px_-16px_rgba(0,0,0,0.6)] overflow-hidden"
            >
              {/* Decorative particles for success */}
              {!isStopLossReached && (
                <div className="absolute inset-0 overflow-hidden pointer-events-none">
                  {[...Array(12)].map((_, i) => (
                    <motion.div
                      key={i}
                      initial={{ y: -20, x: Math.random() * 300 - 150, opacity: 0 }}
                      animate={{ 
                        y: 400, 
                        opacity: [0, 1, 1, 0],
                        rotate: Math.random() * 360 
                      }}
                      transition={{ 
                        duration: 2 + Math.random() * 2, 
                        repeat: Infinity,
                        delay: Math.random() * 2
                      }}
                      className="absolute top-0 left-1/2 w-2 h-2 bg-emerald-400/30 rounded-full"
                    />
                  ))}
                </div>
              )}

              <div className={`w-20 h-20 mx-auto rounded-3xl flex items-center justify-center mb-8 shadow-2xl ${isStopLossReached ? 'bg-rose-500 text-white shadow-rose-500/20' : 'bg-emerald-500 text-black shadow-emerald-500/20'}`}>
                {isStopLossReached ? <ShieldAlert className="w-10 h-10" /> : <Trophy className="w-10 h-10" />}
              </div>
              
              <h3 className="text-2xl font-black text-white mb-3 uppercase tracking-tighter">
                {isStopLossReached ? 'Stop-Loss Atteint' : isTurnLimitReached ? 'Limite de Tours' : isDailyGoalReached ? 'Objectif Journalier !' : 'Objectif Session !'}
              </h3>
              
              <p className="text-sm text-[#8e9299] leading-relaxed mb-10 font-medium">
                {isStopLossReached 
                  ? `Sécurité activée. Vous avez atteint votre limite de perte de ${state.stopLoss.toLocaleString()} F. Reposez-vous.`
                  : isTurnLimitReached
                  ? "Discipline avant tout. Limite de 30 tours atteinte. Revenez demain pour une nouvelle opportunité."
                  : isDailyGoalReached
                  ? "Exceptionnel ! L'objectif journalier de 3 000 F est validé. Votre capital est sécurisé pour aujourd'hui."
                  : `Bravo ! L'objectif de session de ${state.sessionGoal.toLocaleString()} F est atteint avec succès.`}
              </p>

              <div className="space-y-4">
                <button
                  onClick={handleResetSession}
                  disabled={isDailyGoalReached}
                  className={`w-full py-5 rounded-2xl font-bold text-sm uppercase tracking-[0.2em] transition-all transform active:scale-95 ${isDailyGoalReached ? 'bg-[#252d45] text-[#4a5578] cursor-not-allowed' : (isStopLossReached ? 'bg-rose-500 text-white shadow-xl shadow-rose-500/30 hover:bg-rose-600' : 'bg-emerald-500 text-black shadow-xl shadow-emerald-500/30 hover:bg-emerald-400')}`}
                >
                  {isTurnLimitReached ? 'Nouveau Jour' : isDailyGoalReached ? 'Terminé pour aujourd\'hui' : 'Session Suivante'}
                </button>
                
                {isDailyGoalReached && (
                  <button
                    onClick={handleFullReset}
                    className="w-full py-3 text-[10px] font-bold text-[#4a5578] uppercase tracking-widest hover:text-rose-400 transition-colors"
                  >
                    Réinitialiser le Capital (50k)
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Capital Overview */}
      <section className="bg-[#141828] border border-[#252d45] rounded-2xl p-5 overflow-hidden relative">
        <div className="absolute top-0 right-0 w-32 h-32 bg-amber-400/5 rounded-full -mr-16 -mt-16 blur-3xl" />
        <div className="relative z-10">
          <div className="flex items-center justify-between mb-4">
            <span className="text-[10px] text-[#4a5578] font-mono uppercase tracking-[0.2em]">Capital Réel</span>
            <div className="flex items-center gap-3">
              <button 
                onClick={handleFullReset}
                className="text-[9px] font-bold text-rose-500/50 hover:text-rose-500 uppercase tracking-widest transition-colors"
              >
                Reset Total
              </button>
              <div className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${totalProfitSinceReset >= 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-500'}`}>
                {totalProfitSinceReset >= 0 ? '+' : ''}{(totalProfitSinceReset || 0).toLocaleString()} F Profit Total
              </div>
            </div>
          </div>
          <div className="text-center py-2">
            <p className={`text-5xl font-extrabold tracking-tighter ${totalProfitSinceReset >= 0 ? 'text-white' : 'text-rose-400'}`}>
              {(state.realBalance || 0).toLocaleString()} <span className="text-sm font-normal text-[#4a5578]">F</span>
            </p>
            {isDailyGoalReached && (
              <motion.div 
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                className="text-[10px] font-bold text-emerald-400 mt-2 uppercase tracking-widest"
              >
                Objectif Journalier Atteint 🎉
              </motion.div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 mt-6">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex justify-between text-[9px] font-mono text-[#4a5578] uppercase">
                  <span>Objectif Session</span>
                  <span>{Math.max(0, currentSessionProfit).toLocaleString()} / {state.sessionGoal.toLocaleString()} F</span>
                </div>
                <div className="h-1.5 bg-[#0e1220] rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, (Math.max(0, currentSessionProfit) / state.sessionGoal) * 100)}%` }}
                    className={`h-full ${currentSessionProfit >= state.sessionGoal ? 'bg-emerald-400' : 'bg-indigo-500'}`}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex justify-between text-[9px] font-mono text-[#4a5578] uppercase">
                  <span>Stop-Loss Session</span>
                  <span>{totalLostAmount.toLocaleString()} / {state.stopLoss.toLocaleString()} F</span>
                </div>
                <div className="h-1.5 bg-[#0e1220] rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(100, (totalLostAmount / state.stopLoss) * 100)}%` }}
                    className={`h-full ${totalLostAmount >= state.stopLoss ? 'bg-rose-500' : 'bg-amber-500'}`}
                  />
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-[9px] font-mono text-[#4a5578] uppercase">
                <span>Tours du Jour</span>
                <span>{state.turnsToday || 0} / 30</span>
              </div>
              <div className="h-1.5 bg-[#0e1220] rounded-full overflow-hidden">
                <motion.div 
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, ((state.turnsToday || 0) / 30) * 100)}%` }}
                  className={`h-full ${(state.turnsToday || 0) >= 30 ? 'bg-rose-500' : 'bg-blue-500'}`}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tour en Cours (Automated) */}
      <section className="bg-[#141828] border border-[#252d45] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <RefreshCw className={`w-5 h-5 ${consecutiveLosses > 0 ? 'text-rose-400 animate-spin-slow' : 'text-emerald-400'}`} />
            <h2 className="font-bold text-sm uppercase tracking-tight">Tour en Cours</h2>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-mono text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded border border-amber-400/20">
              Session {state.sessionsCompleted + 1}
            </span>
          </div>
        </div>

        {/* Multiplier Carousel */}
        <div className="bg-[#0e1220] border border-[#252d45] rounded-xl overflow-hidden mb-6">
          <div className="flex overflow-x-auto no-scrollbar p-3 gap-3">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(stars => (
              <button
                key={stars}
                onClick={() => setSelectedStars(stars)}
                disabled={isBlocked}
                className={`flex-shrink-0 min-w-[70px] text-center p-2 rounded-lg border transition-all ${
                  selectedStars === stars ? 'bg-amber-400/10 border-amber-400 text-amber-400 scale-105 font-bold shadow-lg shadow-amber-400/10' : 
                  'bg-[#141828] border-[#252d45] text-[#4a5578]'
                } ${isBlocked ? 'opacity-50 cursor-not-allowed' : ''}`}
              >
                <p className="text-[8px] font-mono uppercase">⭐{stars}</p>
                <p className="text-[10px] font-bold">{(Math.floor(currentMartingaleBet * MULTIPLIERS[stars])).toLocaleString()} F</p>
                <p className="text-[7px] opacity-60 font-mono">x{MULTIPLIERS[stars]}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Martingale Sequence Display */}
        <div className="mb-6">
          <p className="text-[9px] text-[#4a5578] uppercase font-mono mb-3 tracking-widest">Séquence Martingale (Mises)</p>
          <div className="grid grid-cols-4 gap-2">
            {[0, 1, 2, 3].map(index => {
              const stepMise = Math.round(state.baseBet * Math.pow(state.martingaleFactor, index));
              // Calculate cumulative loss for this step
              let cumulativeLoss = 0;
              for (let i = 0; i <= index; i++) {
                cumulativeLoss += Math.round(state.baseBet * Math.pow(state.martingaleFactor, i));
              }

              const isActive = consecutiveLosses === index;
              const isPast = consecutiveLosses > index;
              return (
                <div
                  key={index}
                  className={`flex flex-col items-center py-2 rounded-xl border transition-all text-center ${
                    isActive ? 'bg-amber-400/10 border-amber-400 text-amber-400 scale-105 shadow-lg shadow-amber-400/10' : 
                    isPast ? 'bg-rose-500/5 border-rose-500/20 text-rose-500/50' :
                    'bg-[#0e1220] border-[#252d45] text-[#4a5578]'
                  }`}
                >
                  <p className="text-xs font-bold">{stepMise.toLocaleString()}</p>
                  <p className="text-[7px] font-mono uppercase opacity-50">Cumul: -{cumulativeLoss.toLocaleString()}</p>
                  <p className="text-[7px] font-mono uppercase opacity-70">Mise {index + 1}</p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Mise Conseillée */}
        <div className="bg-gradient-to-br from-[#1c2235] to-[#0e1220] rounded-2xl p-6 border border-white/5 text-center mb-6 shadow-inner">
          <p className="text-[10px] text-[#4a5578] uppercase tracking-[0.2em] mb-2">Mise Conseillée</p>
          <p className="text-4xl font-extrabold text-white tracking-tighter">
            {currentMartingaleBet.toLocaleString()} <span className="text-sm font-normal text-[#4a5578]">F</span>
          </p>
          <p className="text-[9px] text-[#4a5578] mt-2 font-mono">
            {consecutiveLosses === 0 ? 'Mise de base — aucune perte' : `Récupération x${state.martingaleFactor} (${consecutiveLosses} pertes)`}
          </p>
        </div>

        {/* Recovery Analysis */}
        {consecutiveLosses > 0 && (
          <div className="bg-black/20 rounded-xl p-4 border border-white/5 mb-6 space-y-2">
            <div className="flex justify-between items-center text-[10px] font-mono">
              <span className="text-[#4a5578]">Dette Cumulée:</span>
              <span className="text-rose-400">-{totalLostAmount.toLocaleString()} F</span>
            </div>
            <div className="flex justify-between items-center text-[10px] font-mono">
              <span className="text-[#4a5578]">Gain si Victoire:</span>
              <span className="text-emerald-400">+{potentialGain.toLocaleString()} F</span>
            </div>
            <div className="pt-2 border-t border-white/5 flex justify-between items-center">
              <span className="text-[10px] font-bold uppercase text-[#4a5578]">Net après Récup:</span>
              <span className={`text-xs font-bold ${recoveryNet >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {recoveryNet >= 0 ? '+' : ''}{recoveryNet.toLocaleString()} F
              </span>
            </div>
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-4">
          <button
            onClick={() => handleQuickLog('win')}
            disabled={isBlocked}
            className={`font-bold py-4 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all shadow-lg ${isBlocked ? 'bg-[#252d45] text-[#4a5578] cursor-not-allowed' : 'bg-emerald-500 hover:bg-emerald-600 text-black shadow-emerald-500/20'}`}
          >
            <Trophy className="w-5 h-5" />
            <span className="text-[10px] uppercase tracking-widest">J'ai Gagné</span>
          </button>
          <button
            onClick={() => handleQuickLog('lose')}
            disabled={isBlocked}
            className={`font-bold py-4 rounded-2xl flex flex-col items-center justify-center gap-1 transition-all shadow-lg ${isBlocked ? 'bg-[#252d45] text-[#4a5578] cursor-not-allowed' : 'bg-rose-500 hover:bg-rose-600 text-white shadow-rose-500/20'}`}
          >
            <TrendingDown className="w-5 h-5" />
            <span className="text-[10px] uppercase tracking-widest">J'ai Perdu</span>
          </button>
        </div>
      </section>

      {/* AI Strategy Section */}
      <section className="bg-gradient-to-br from-[#1c2235] to-[#141828] border border-orange-500/30 rounded-2xl p-5 shadow-xl shadow-orange-500/5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Brain className="w-5 h-5 text-orange-500" />
            <h2 className="font-bold text-sm uppercase tracking-tight">Intelligence Stratégique</h2>
          </div>
          <button 
            onClick={handleGetStrategy}
            disabled={isAnalyzing}
            className="text-[10px] font-bold text-orange-500 uppercase tracking-widest hover:underline disabled:opacity-50"
          >
            {isAnalyzing ? 'Analyse...' : 'Actualiser'}
          </button>
        </div>

        {strategy ? (
          <div className="space-y-3">
            <div className="flex gap-3">
              <div className="flex-1 bg-black/20 rounded-xl p-3 border border-white/5">
                <p className="text-[9px] text-[#4a5578] uppercase mb-1">Mise Optimale</p>
                <p className="text-lg font-bold text-amber-400">{(strategy.nextBet || 0).toLocaleString()} F</p>
              </div>
              <div className="flex-1 bg-black/20 rounded-xl p-3 border border-white/5">
                <p className="text-[9px] text-[#4a5578] uppercase mb-1">Objectif Cote</p>
                <p className="text-lg font-bold text-emerald-400">x{strategy.targetMultiplier}</p>
              </div>
            </div>
            <p className="text-xs text-[#cdd3e8] leading-relaxed italic">
              "{strategy.advice}"
            </p>
          </div>
        ) : (
          <div className="text-center py-4">
            <p className="text-xs text-[#4a5578]">Analyse ton historique pour recevoir des conseils personnalisés.</p>
          </div>
        )}
      </section>

      {/* Screenshot Analysis */}
      <section className="bg-[#141828] border border-[#252d45] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Camera className="w-5 h-5 text-blue-400" />
            <h2 className="font-bold text-sm uppercase tracking-tight">Analyse de Capture</h2>
          </div>
          <input 
            type="file" 
            accept="image/*" 
            className="hidden" 
            ref={fileInputRef}
            onChange={handleFileUpload}
          />
          <button 
            onClick={() => fileInputRef.current?.click()}
            className="bg-blue-500/10 text-blue-400 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-widest border border-blue-500/20"
          >
            Scanner
          </button>
        </div>

        {isAnalyzing ? (
          <div className="flex flex-col items-center py-8 gap-3">
            <Loader2 className="w-8 h-8 text-blue-400 animate-spin" />
            <p className="text-xs text-[#4a5578] animate-pulse">L'IA déchiffre la grille...</p>
          </div>
        ) : prediction ? (
          <div className="space-y-6">
            <div className="flex flex-col items-center gap-4">
              <div className="grid grid-cols-5 gap-1 bg-black/20 p-2 rounded-xl border border-white/5">
                {[...Array(25)].map((_, i) => (
                  <div 
                    key={i} 
                    className={`w-8 h-8 rounded-md flex items-center justify-center text-[10px] font-bold transition-all duration-500 ${
                      prediction.recommendedCells.includes(i) 
                        ? 'bg-emerald-500 text-black shadow-[0_0_15px_rgba(52,211,153,0.4)] scale-105' 
                        : 'bg-[#252d45] text-[#4a5578]'
                    }`}
                  >
                    {prediction.recommendedCells.includes(i) ? '⭐' : i}
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-4 w-full">
                <div className="flex-1 bg-black/20 rounded-xl p-3 border border-white/5 text-center">
                  <p className="text-[9px] text-[#4a5578] uppercase mb-1">Confiance</p>
                  <p className="text-sm font-bold text-emerald-400">{prediction.confidence}%</p>
                </div>
                <div className="flex-1 bg-black/20 rounded-xl p-3 border border-white/5 text-center">
                  <p className="text-[9px] text-[#4a5578] uppercase mb-1">Cases Sûres</p>
                  <p className="text-sm font-bold text-blue-400">{prediction.recommendedCells.length}</p>
                </div>
              </div>
            </div>
            <div className="bg-blue-500/5 border border-blue-500/10 rounded-xl p-4">
              <p className="text-xs text-blue-300 leading-relaxed">
                <span className="font-bold uppercase mr-2 text-blue-400">Conseil IA:</span>
                {prediction.reasoning}
              </p>
            </div>
          </div>
        ) : (
          <div className="border-2 border-dashed border-[#252d45] rounded-xl py-8 flex flex-col items-center gap-2">
            <Camera className="w-6 h-6 text-[#252d45]" />
            <p className="text-[10px] text-[#4a5578] uppercase tracking-widest">Importe une capture d'écran</p>
          </div>
        )}
      </section>

      {/* Session Settings */}
      <section className="bg-[#141828] border border-[#252d45] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-indigo-400" />
            <h2 className="font-bold text-sm uppercase tracking-tight">Réglages Stratégie</h2>
          </div>
          <button 
            onClick={() => {
              if(confirm("Réinitialiser tout le capital et l'historique ?")) {
                onUpdateState({ 
                  realBalance: 50000, 
                  initialRealBalance: 50000,
                  history: [],
                  baseBet: 500,
                  sessionsCompleted: 0
                });
              }
            }}
            className="text-[9px] font-bold text-rose-500 uppercase tracking-widest hover:underline"
          >
            Reset Total
          </button>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-[10px] text-[#4a5578] uppercase font-mono mb-1 block">Mise de Base (F)</label>
            <input
              type="number"
              value={state.baseBet || 500}
              onChange={e => onUpdateState({ baseBet: parseFloat(e.target.value) || 500 })}
              className="w-full bg-[#0e1220] border border-[#252d45] rounded-xl px-4 py-3 text-sm focus:border-indigo-500 outline-none transition-colors"
            />
          </div>
          <div>
            <label className="text-[10px] text-[#4a5578] uppercase font-mono mb-1 block">Stop-Loss (F)</label>
            <input
              type="number"
              value={state.stopLoss || 5000}
              onChange={e => onUpdateState({ stopLoss: parseFloat(e.target.value) || 0 })}
              className="w-full bg-[#0e1220] border border-[#252d45] rounded-xl px-4 py-3 text-sm focus:border-rose-500 outline-none transition-colors"
            />
          </div>
          <div>
            <label className="text-[10px] text-[#4a5578] uppercase font-mono mb-1 block">Objectif Session (F)</label>
            <input
              type="number"
              value={state.sessionGoal || 1500}
              onChange={e => onUpdateState({ sessionGoal: parseFloat(e.target.value) || 0 })}
              className="w-full bg-[#0e1220] border border-[#252d45] rounded-xl px-4 py-3 text-sm focus:border-indigo-500 outline-none transition-colors"
            />
          </div>
          <div>
            <label className="text-[10px] text-[#4a5578] uppercase font-mono mb-1 block">Facteur Martingale</label>
            <input
              type="number"
              step="0.1"
              value={state.martingaleFactor || 1.5}
              onChange={e => onUpdateState({ martingaleFactor: parseFloat(e.target.value) || 1.5 })}
              className="w-full bg-[#0e1220] border border-[#252d45] rounded-xl px-4 py-3 text-sm focus:border-indigo-500 outline-none transition-colors"
            />
          </div>
          <div className="col-span-2">
            <label className="text-[10px] text-[#4a5578] uppercase font-mono mb-1 block">Clé API Gemini Personnalisée (Optionnel)</label>
            <input
              type="password"
              placeholder="Laissez vide pour utiliser la clé par défaut"
              value={state.customApiKey || ''}
              onChange={e => onUpdateState({ customApiKey: e.target.value })}
              className="w-full bg-[#0e1220] border border-[#252d45] rounded-xl px-4 py-3 text-sm focus:border-orange-500 outline-none transition-colors font-mono"
            />
            <p className="text-[8px] text-[#4a5578] mt-1 italic">Votre clé est stockée localement sur votre appareil.</p>
          </div>
        </div>
      </section>

      {/* History Section */}
      <section className="bg-[#141828] border border-[#252d45] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <HistoryIcon className="w-5 h-5 text-blue-400" />
            <h2 className="font-bold text-sm uppercase tracking-tight">Historique Session</h2>
          </div>
          <span className="text-[10px] font-mono text-[#4a5578]">
            {state.history.length} tours
          </span>
        </div>
        
        <div className="space-y-2 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
          {state.history.length > 0 ? (
            state.history.map((record, idx) => (
              <div 
                key={record.id} 
                className={`flex items-center justify-between p-3 rounded-xl border ${record.type === 'win' ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-rose-500/5 border-rose-500/20'}`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${record.type === 'win' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                    {record.type === 'win' ? <Trophy className="w-4 h-4" /> : <TrendingDown className="w-4 h-4" />}
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-white uppercase tracking-tight">
                      {record.type === 'win' ? 'Gagné' : 'Perdu'}
                    </p>
                    <p className="text-[8px] text-[#4a5578] font-mono">
                      {new Date(record.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className={`text-xs font-bold ${record.type === 'win' ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {record.type === 'win' ? `+${record.profit.toLocaleString()}` : `-${record.amount.toLocaleString()}`} F
                  </p>
                  <p className="text-[8px] text-[#4a5578] font-mono">
                    Mise: {record.amount.toLocaleString()} F
                  </p>
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-8 border-2 border-dashed border-[#252d45] rounded-xl">
              <p className="text-[10px] text-[#4a5578] uppercase tracking-widest">Aucun tour enregistré</p>
            </div>
          )}
        </div>
      </section>

      {/* Session History Summary */}
      <section className="bg-[#141828] border border-[#252d45] rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-400" />
            <h2 className="font-bold text-sm uppercase tracking-tight">Résumé des Sessions</h2>
          </div>
          <span className="text-[10px] font-mono text-[#4a5578]">
            {(state.sessionHistory || []).length} sessions
          </span>
        </div>
        
        <div className="space-y-2 max-h-60 overflow-y-auto pr-2 custom-scrollbar">
          {(state.sessionHistory || []).length > 0 ? (
            [...(state.sessionHistory || [])].reverse().map((session) => (
              <div 
                key={session.id} 
                className={`flex items-center justify-between p-3 rounded-xl border ${session.profit >= 0 ? 'bg-emerald-500/5 border-emerald-500/20' : 'bg-rose-500/5 border-rose-500/20'}`}
              >
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${session.profit >= 0 ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'}`}>
                    {session.endReason === 'goal' ? <Trophy className="w-4 h-4" /> : session.endReason === 'stop-loss' ? <ShieldAlert className="w-4 h-4" /> : <Calendar className="w-4 h-4" />}
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-white uppercase tracking-tight">
                      {session.endReason === 'goal' ? 'Objectif Atteint' : session.endReason === 'stop-loss' ? 'Stop-Loss' : 'Session Terminée'}
                    </p>
                    <p className="text-[8px] text-[#4a5578] font-mono">
                      {new Date(session.timestamp).toLocaleDateString()} — {new Date(session.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className={`text-xs font-bold ${session.profit >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {session.profit >= 0 ? '+' : ''}{session.profit.toLocaleString()} F
                  </p>
                  <p className="text-[8px] text-[#4a5578] font-mono">
                    {session.turns} tours
                  </p>
                </div>
              </div>
            ))
          ) : (
            <div className="text-center py-8 border-2 border-dashed border-[#252d45] rounded-xl">
              <p className="text-[10px] text-[#4a5578] uppercase tracking-widest">Aucune session terminée</p>
            </div>
          )}
        </div>
      </section>

      {/* Discipline Alerts */}
      <div className="space-y-3">
        {currentSessionProfit >= state.sessionGoal && (
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-4 flex gap-3 items-start">
            <ShieldAlert className="w-5 h-5 text-emerald-500 shrink-0" />
            <div>
              <p className="text-xs font-bold text-emerald-400 uppercase tracking-tight">Session Terminée !</p>
              <p className="text-[10px] text-emerald-400/70 mt-1 leading-relaxed">
                Félicitations ! Tu as atteint ton objectif de session (+{state.sessionGoal.toLocaleString()} F). Prends une pause obligatoire avant la prochaine session.
              </p>
            </div>
          </div>
        )}

        {totalLostAmount >= (state.stopLoss || 0) && (
          <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 flex gap-3 items-start">
            <AlertCircle className="w-5 h-5 text-rose-500 shrink-0" />
            <div>
              <p className="text-xs font-bold text-rose-500 uppercase tracking-tight">Stop-Loss Atteint !</p>
              <p className="text-[10px] text-rose-500/70 mt-1 leading-relaxed">
                Attention ! Ton cumul de pertes consécutives ({(totalLostAmount || 0).toLocaleString()} F) a atteint ton seuil de Stop-Loss ({(state.stopLoss || 0).toLocaleString()} F). Arrête immédiatement !
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
