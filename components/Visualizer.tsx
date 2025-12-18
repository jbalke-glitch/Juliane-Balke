
import React from 'react';

interface VisualizerProps {
  isActive: boolean;
}

export const Visualizer: React.FC<VisualizerProps> = ({ isActive }) => {
  const animationClass = isActive ? 'animate-pulse' : '';

  return (
    <div className="relative w-64 h-64 md:w-80 md:h-80 flex items-center justify-center">
      <div
        className={`absolute w-full h-full rounded-full bg-sky-500/10 transition-all duration-1000 ${animationClass}`}
        style={{ animationDuration: '4s' }}
      ></div>
      <div
        className={`absolute w-3/4 h-3/4 rounded-full bg-sky-500/20 transition-all duration-1000 ${animationClass}`}
        style={{ animationDelay: '0.2s', animationDuration: '4s' }}
      ></div>
      <div className="w-1/2 h-1/2 rounded-full bg-sky-500/50"></div>
    </div>
  );
};
