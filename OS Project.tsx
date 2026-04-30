import React, { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, Zap, Cpu, Clock, TrendingDown } from 'lucide-react';

const EnergyAwareScheduler = () => {
  const [processes, setProcesses] = useState([
    { id: 1, name: 'P1', arrivalTime: 0, burstTime: 8, deadline: 20, priority: 2, remainingTime: 8, color: '#3b82f6' },
    { id: 2, name: 'P2', arrivalTime: 2, burstTime: 4, deadline: 12, priority: 1, remainingTime: 4, color: '#10b981' },
    { id: 3, name: 'P3', arrivalTime: 4, burstTime: 6, deadline: 18, priority: 3, remainingTime: 6, color: '#f59e0b' },
    { id: 4, name: 'P4', arrivalTime: 6, burstTime: 3, deadline: 15, priority: 1, remainingTime: 3, color: '#ef4444' },
    { id: 5, name: 'P5', arrivalTime: 8, burstTime: 5, deadline: 22, priority: 2, remainingTime: 5, color: '#8b5cf6' },
  ]);
  
  const [isRunning, setIsRunning] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [executionHistory, setExecutionHistory] = useState([]);
  const [metrics, setMetrics] = useState({
    totalEnergy: 0,
    avgResponseTime: 0,
    cpuUtilization: 0,
    missedDeadlines: 0
  });
  const [cpuFrequency, setCpuFrequency] = useState(1.0);
  const [voltage, setVoltage] = useState(1.0);
  
  const animationRef = useRef(null);

  // DVFS - Dynamic Voltage and Frequency Scaling
  const calculateOptimalFrequency = (urgency, load) => {
    // urgency: how close to deadline (0-1, 1 is urgent)
    // load: CPU load (0-1)
    const baseFreq = 0.5; // Minimum frequency
    const urgencyWeight = urgency * 0.3;
    const loadWeight = load * 0.2;
    return Math.min(baseFreq + urgencyWeight + loadWeight, 1.0);
  };

  // Energy consumption: E = C * V^2 * f (simplified model)
  const calculateEnergy = (voltage, frequency, time) => {
    const capacitance = 1.0; // Normalized
    return capacitance * Math.pow(voltage, 2) * frequency * time;
  };

  // EA-EDF Scheduling Algorithm
  const scheduleNextProcess = (time, readyQueue) => {
    if (readyQueue.length === 0) return null;

    // Calculate slack time for each process (deadline - remaining time - current time)
    const processesWithSlack = readyQueue.map(p => ({
      ...p,
      slack: p.deadline - p.remainingTime - time,
      urgency: Math.max(0, 1 - (p.deadline - time) / p.deadline)
    }));

    // Sort by: 1) deadline (EDF), 2) priority, 3) arrival time
    processesWithSlack.sort((a, b) => {
      if (a.deadline !== b.deadline) return a.deadline - b.deadline;
      if (a.priority !== b.priority) return a.priority - b.priority;
      return a.arrivalTime - b.arrivalTime;
    });

    const selected = processesWithSlack[0];
    const cpuLoad = readyQueue.length / processes.length;
    
    // Adjust frequency based on urgency and load
    const optimalFreq = calculateOptimalFrequency(selected.urgency, cpuLoad);
    const optimalVoltage = 0.6 + (optimalFreq * 0.4); // Linear voltage scaling
    
    return {
      process: selected,
      frequency: optimalFreq,
      voltage: optimalVoltage
    };
  };

  const runScheduler = () => {
    const localProcesses = [...processes];
    const history = [];
    let time = 0;
    let totalEnergy = 0;
    let totalResponseTime = 0;
    let completedProcesses = 0;
    let missedDeadlines = 0;
    let busyTime = 0;

    while (localProcesses.some(p => p.remainingTime > 0)) {
      // Get ready queue (arrived and not completed)
      const readyQueue = localProcesses.filter(
        p => p.arrivalTime <= time && p.remainingTime > 0
      );

      const scheduled = scheduleNextProcess(time, readyQueue);

      if (scheduled) {
        const { process, frequency, voltage } = scheduled;
        const actualExecutionTime = 1 / frequency; // Time unit adjusted by frequency
        const energyConsumed = calculateEnergy(voltage, frequency, actualExecutionTime);
        
        // Execute for one time unit (scaled by frequency)
        const processIndex = localProcesses.findIndex(p => p.id === process.id);
        localProcesses[processIndex].remainingTime -= 1;
        
        history.push({
          time: time,
          processId: process.id,
          processName: process.name,
          frequency: frequency,
          voltage: voltage,
          energy: energyConsumed,
          color: process.color
        });

        totalEnergy += energyConsumed;
        busyTime += 1;

        // Check if process completed
        if (localProcesses[processIndex].remainingTime === 0) {
          completedProcesses++;
          const responseTime = time + 1 - process.arrivalTime;
          totalResponseTime += responseTime;
          
          if (time + 1 > process.deadline) {
            missedDeadlines++;
          }
        }
      } else {
        // Idle - use minimum power
        const idleEnergy = calculateEnergy(0.6, 0.3, 1);
        totalEnergy += idleEnergy;
        history.push({
          time: time,
          processId: null,
          processName: 'IDLE',
          frequency: 0.3,
          voltage: 0.6,
          energy: idleEnergy,
          color: '#6b7280'
        });
      }

      time++;
      if (time > 50) break; // Safety limit
    }

    setExecutionHistory(history);
    setMetrics({
      totalEnergy: totalEnergy.toFixed(2),
      avgResponseTime: completedProcesses > 0 ? (totalResponseTime / completedProcesses).toFixed(2) : 0,
      cpuUtilization: ((busyTime / time) * 100).toFixed(1),
      missedDeadlines: missedDeadlines
    });
  };

  const stepSimulation = () => {
    if (currentTime >= executionHistory.length) {
      setIsRunning(false);
      return;
    }

    const step = executionHistory[currentTime];
    setCpuFrequency(step.frequency);
    setVoltage(step.voltage);
    setCurrentTime(prev => prev + 1);
  };

  useEffect(() => {
    if (isRunning && currentTime < executionHistory.length) {
      animationRef.current = setTimeout(stepSimulation, 500);
    } else if (currentTime >= executionHistory.length) {
      setIsRunning(false);
    }
    return () => clearTimeout(animationRef.current);
  }, [isRunning, currentTime]);

  const handleStart = () => {
    if (executionHistory.length === 0) {
      runScheduler();
    }
    setIsRunning(true);
  };

  const handleReset = () => {
    setIsRunning(false);
    setCurrentTime(0);
    setExecutionHistory([]);
    setCpuFrequency(1.0);
    setVoltage(1.0);
    setProcesses(processes.map(p => ({ ...p, remainingTime: p.burstTime })));
    setMetrics({ totalEnergy: 0, avgResponseTime: 0, cpuUtilization: 0, missedDeadlines: 0 });
  };

  const getCurrentStep = () => {
    return currentTime > 0 ? executionHistory[currentTime - 1] : null;
  };

  const currentStep = getCurrentStep();

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-slate-800 to-gray-900 text-white p-6">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-blue-400 to-purple-500 bg-clip-text text-transparent">
            Energy-Aware CPU Scheduler
          </h1>
          <p className="text-gray-400">EA-EDF with Dynamic Voltage and Frequency Scaling (DVFS)</p>
        </div>

        {/* Controls */}
        <div className="bg-gray-800 rounded-lg p-6 mb-6 border border-gray-700">
          <div className="flex gap-4 items-center">
            <button
              onClick={handleStart}
              disabled={isRunning}
              className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 px-6 py-2 rounded-lg flex items-center gap-2 transition-colors"
            >
              <Play size={20} />
              Start
            </button>
            <button
              onClick={() => setIsRunning(false)}
              disabled={!isRunning}
              className="bg-yellow-600 hover:bg-yellow-700 disabled:bg-gray-600 px-6 py-2 rounded-lg flex items-center gap-2 transition-colors"
            >
              <Pause size={20} />
              Pause
            </button>
            <button
              onClick={handleReset}
              className="bg-red-600 hover:bg-red-700 px-6 py-2 rounded-lg flex items-center gap-2 transition-colors"
            >
              <RotateCcw size={20} />
              Reset
            </button>
            <div className="ml-auto text-lg font-mono bg-gray-700 px-4 py-2 rounded">
              Time: {currentTime}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
          {/* Real-time Metrics */}
          <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <Cpu className="text-blue-400" />
              Current State
            </h2>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between mb-2">
                  <span className="text-gray-400">CPU Frequency</span>
                  <span className="font-mono">{(cpuFrequency * 100).toFixed(0)}%</span>
                </div>
                <div className="w-full bg-gray-700 rounded-full h-3">
                  <div
                    className="bg-gradient-to-r from-blue-500 to-cyan-400 h-3 rounded-full transition-all duration-300"
                    style={{ width: `${cpuFrequency * 100}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between mb-2">
                  <span className="text-gray-400">Voltage</span>
                  <span className="font-mono">{voltage.toFixed(2)}V</span>
                </div>
                <div className="w-full bg-gray-700 rounded-full h-3">
                  <div
                    className="bg-gradient-to-r from-yellow-500 to-orange-400 h-3 rounded-full transition-all duration-300"
                    style={{ width: `${(voltage / 1.2) * 100}%` }}
                  />
                </div>
              </div>
              {currentStep && (
                <div className="mt-4 p-4 bg-gray-700 rounded-lg">
                  <div className="font-semibold text-lg mb-2">
                    Running: <span style={{ color: currentStep.color }}>{currentStep.processName}</span>
                  </div>
                  <div className="text-sm text-gray-400">
                    Energy: {currentStep.energy.toFixed(3)} J
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Performance Metrics */}
          <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
            <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
              <TrendingDown className="text-green-400" />
              Performance Metrics
            </h2>
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-gray-700 p-4 rounded-lg">
                <div className="text-gray-400 text-sm mb-1">Total Energy</div>
                <div className="text-2xl font-bold text-yellow-400 flex items-center gap-2">
                  <Zap size={24} />
                  {metrics.totalEnergy} J
                </div>
              </div>
              <div className="bg-gray-700 p-4 rounded-lg">
                <div className="text-gray-400 text-sm mb-1">Avg Response Time</div>
                <div className="text-2xl font-bold text-blue-400 flex items-center gap-2">
                  <Clock size={24} />
                  {metrics.avgResponseTime}
                </div>
              </div>
              <div className="bg-gray-700 p-4 rounded-lg">
                <div className="text-gray-400 text-sm mb-1">CPU Utilization</div>
                <div className="text-2xl font-bold text-green-400">
                  {metrics.cpuUtilization}%
                </div>
              </div>
              <div className="bg-gray-700 p-4 rounded-lg">
                <div className="text-gray-400 text-sm mb-1">Missed Deadlines</div>
                <div className="text-2xl font-bold text-red-400">
                  {metrics.missedDeadlines}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Process Table */}
        <div className="bg-gray-800 rounded-lg p-6 border border-gray-700 mb-6">
          <h2 className="text-xl font-semibold mb-4">Process Queue</h2>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-700">
                  <th className="text-left py-2 px-4">Process</th>
                  <th className="text-left py-2 px-4">Arrival</th>
                  <th className="text-left py-2 px-4">Burst</th>
                  <th className="text-left py-2 px-4">Deadline</th>
                  <th className="text-left py-2 px-4">Priority</th>
                  <th className="text-left py-2 px-4">Remaining</th>
                </tr>
              </thead>
              <tbody>
                {processes.map(p => (
                  <tr key={p.id} className="border-b border-gray-700 hover:bg-gray-750">
                    <td className="py-2 px-4">
                      <span className="inline-block w-3 h-3 rounded-full mr-2" style={{ backgroundColor: p.color }} />
                      {p.name}
                    </td>
                    <td className="py-2 px-4 font-mono">{p.arrivalTime}</td>
                    <td className="py-2 px-4 font-mono">{p.burstTime}</td>
                    <td className="py-2 px-4 font-mono">{p.deadline}</td>
                    <td className="py-2 px-4 font-mono">{p.priority}</td>
                    <td className="py-2 px-4 font-mono">{p.remainingTime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Gantt Chart */}
        {executionHistory.length > 0 && (
          <div className="bg-gray-800 rounded-lg p-6 border border-gray-700">
            <h2 className="text-xl font-semibold mb-4">Execution Timeline</h2>
            <div className="overflow-x-auto">
              <div className="flex gap-1 min-w-max">
                {executionHistory.slice(0, currentTime).map((step, idx) => (
                  <div
                    key={idx}
                    className="relative group"
                    style={{
                      width: '40px',
                      height: '60px',
                      backgroundColor: step.color,
                      opacity: 0.9
                    }}
                  >
                    <div className="absolute inset-0 flex items-center justify-center text-xs font-bold">
                      {step.processName}
                    </div>
                    <div className="absolute bottom-0 left-0 right-0 text-center text-xs bg-black bg-opacity-50 py-1">
                      {idx}
                    </div>
                    <div className="absolute hidden group-hover:block bg-black text-white text-xs p-2 rounded shadow-lg -top-20 left-1/2 transform -translate-x-1/2 whitespace-nowrap z-10">
                      <div>Time: {step.time}</div>
                      <div>Process: {step.processName}</div>
                      <div>Freq: {(step.frequency * 100).toFixed(0)}%</div>
                      <div>Energy: {step.energy.toFixed(3)}J</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default EnergyAwareScheduler;