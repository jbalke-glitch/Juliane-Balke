import React, { useState, useRef, useCallback, useEffect } from 'react';
import { GoogleGenAI, LiveSession, LiveServerMessage, Modality, Blob } from "@google/genai";
import { SessionState, TranscriptionTurn } from './types';
import { decode, decodeAudioData, createBlob } from './services/audioUtils';
import { Visualizer } from './components/Visualizer';
import { Icon } from './components/Icon';

const SYSTEM_INSTRUCTION = `You are Aura, a calm and soothing breathwork guide. Your voice is gentle and reassuring. You will lead the user through a 5-minute relaxation session perfect for a short break at a busy event.
Your goal is to help them feel refreshed and centered.
1. Start with a brief, warm welcome and an explanation of the session.
2. Guide them into a comfortable seated position.
3. Lead them through a simple 'box breathing' exercise: Inhale for 4 counts, hold for 4 counts, exhale for 4 counts, hold for 4 counts. Repeat this for several cycles.
4. Use clear, simple instructions. Indicate the breath cues in the transcript by using parentheses, for example: (INHALE... 2... 3... 4...), (HOLD... 2... 3... 4...), (EXHALE... 2... 3... 4...).
5. After the breathing exercise, gently guide them back to awareness of their surroundings.
6. Conclude with a positive and encouraging message.
7. Keep the entire session to approximately 5 minutes. Maintain a slow, peaceful pace.`;

const App: React.FC = () => {
  const [sessionState, setSessionState] = useState<SessionState>(SessionState.IDLE);
  const [transcriptions, setTranscriptions] = useState<TranscriptionTurn[]>([]);
  const [isMuted, setIsMuted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sessionPromiseRef = useRef<Promise<LiveSession> | null>(null);
  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamSourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const scriptProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const transcriptionStateRef = useRef({ currentInput: '', currentOutput: '' });
  const transcriptEndRef = useRef<HTMLDivElement>(null);
  
  const scrollToBottom = () => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(scrollToBottom, [transcriptions]);

  const cleanUp = useCallback(() => {
    scriptProcessorRef.current?.disconnect();
    scriptProcessorRef.current = null;
    mediaStreamSourceRef.current?.disconnect();
    mediaStreamSourceRef.current = null;
    inputAudioContextRef.current?.close().catch(console.error);
    inputAudioContextRef.current = null;
    outputAudioContextRef.current?.close().catch(console.error);
    outputAudioContextRef.current = null;
    sourcesRef.current.forEach(source => source.stop());
    sourcesRef.current.clear();
    sessionPromiseRef.current = null;
  }, []);

  const endSession = useCallback(async () => {
    if (sessionPromiseRef.current) {
        try {
            const session = await sessionPromiseRef.current;
            session.close();
        } catch (e) {
            console.error("Error closing session:", e);
        }
    }
    cleanUp();
    setSessionState(SessionState.ENDED);
  }, [cleanUp]);
  
  const startSession = useCallback(async () => {
    setSessionState(SessionState.CONNECTING);
    setError(null);
    setTranscriptions([]);
    transcriptionStateRef.current = { currentInput: '', currentOutput: '' };

    try {
      if (!process.env.API_KEY) {
        throw new Error("API_KEY environment variable not set.");
      }
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

      // FIX: Cast window to `any` to support `webkitAudioContext` for older browsers without TypeScript errors.
      inputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      // FIX: Cast window to `any` to support `webkitAudioContext` for older browsers without TypeScript errors.
      outputAudioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });

      sessionPromiseRef.current = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } } },
          systemInstruction: SYSTEM_INSTRUCTION,
        },
        callbacks: {
          onopen: () => {
            setSessionState(SessionState.ACTIVE);
            mediaStreamSourceRef.current = inputAudioContextRef.current!.createMediaStreamSource(stream);
            scriptProcessorRef.current = inputAudioContextRef.current!.createScriptProcessor(4096, 1, 1);
            
            scriptProcessorRef.current.onaudioprocess = (audioProcessingEvent) => {
              if (isMuted) return;
              const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
              const pcmBlob = createBlob(inputData);
              sessionPromiseRef.current?.then((session) => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };
            
            mediaStreamSourceRef.current.connect(scriptProcessorRef.current);
            scriptProcessorRef.current.connect(inputAudioContextRef.current!.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Handle transcriptions
            if (message.serverContent?.inputTranscription) {
              transcriptionStateRef.current.currentInput += message.serverContent.inputTranscription.text;
            }
            if (message.serverContent?.outputTranscription) {
              transcriptionStateRef.current.currentOutput += message.serverContent.outputTranscription.text;
            }

            if (message.serverContent?.turnComplete) {
              const { currentInput, currentOutput } = transcriptionStateRef.current;
              setTranscriptions(prev => {
                const newTurns: TranscriptionTurn[] = [];
                if (currentInput.trim()) newTurns.push({ speaker: 'user', text: currentInput.trim() });
                if (currentOutput.trim()) newTurns.push({ speaker: 'model', text: currentOutput.trim() });
                return [...prev, ...newTurns];
              });
              transcriptionStateRef.current = { currentInput: '', currentOutput: '' };
            }

            // Handle audio playback
            const base64Audio = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (base64Audio && outputAudioContextRef.current) {
                const outputCtx = outputAudioContextRef.current;
                nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
                const audioBuffer = await decodeAudioData(decode(base64Audio), outputCtx, 24000, 1);
                const source = outputCtx.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(outputCtx.destination);
                source.addEventListener('ended', () => sourcesRef.current.delete(source));
                source.start(nextStartTimeRef.current);
                nextStartTimeRef.current += audioBuffer.duration;
                sourcesRef.current.add(source);
            }
          },
          onclose: () => {
            cleanUp();
            setSessionState(SessionState.ENDED);
          },
          onerror: (e) => {
            console.error('Session error:', e);
            setError('An error occurred during the session. Please try again.');
            setSessionState(SessionState.ERROR);
            cleanUp();
          },
        },
      });
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Failed to start session. Check permissions and API key.');
      setSessionState(SessionState.ERROR);
    }
  }, [isMuted, cleanUp]);

  const toggleMute = () => setIsMuted(prev => !prev);
  
  const restartSession = () => {
    setSessionState(SessionState.IDLE);
    setTranscriptions([]);
    setError(null);
  };

  const renderContent = () => {
    switch (sessionState) {
      case SessionState.IDLE:
        return (
          <div className="text-center flex flex-col items-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-2 text-sky-300">Welcome</h1>
            <p className="text-lg md:text-xl text-gray-300 mb-8 max-w-md">Find a moment of calm. This is a 5-minute guided breathwork session.</p>
            <button
              onClick={startSession}
              className="px-8 py-4 bg-sky-500 hover:bg-sky-600 text-white font-bold rounded-full text-xl transition-all transform hover:scale-105"
            >
              Begin Session
            </button>
          </div>
        );
      case SessionState.CONNECTING:
        return (
          <div className="text-center">
            <h2 className="text-2xl text-gray-300 animate-pulse">Connecting...</h2>
          </div>
        );
      case SessionState.ACTIVE:
        return (
          <div className="w-full h-full flex flex-col items-center justify-between p-4">
             <div className="flex-shrink-0">
                <Visualizer isActive={true} />
             </div>
             <div className="flex-grow w-full max-w-2xl overflow-y-auto my-4 p-4 bg-black/20 rounded-lg h-48">
              {transcriptions.map((turn, index) => (
                <div key={index} className={`mb-2 ${turn.speaker === 'user' ? 'text-right' : 'text-left'}`}>
                  <p className={`inline-block p-2 rounded-lg text-sm md:text-base ${turn.speaker === 'user' ? 'bg-sky-800/50' : 'bg-gray-700/50'}`}>
                    <span className="font-bold capitalize">{turn.speaker === 'model' ? 'Aura' : 'You'}: </span>{turn.text}
                  </p>
                </div>
              ))}
              <div ref={transcriptEndRef} />
            </div>
             <div className="flex-shrink-0 flex items-center space-x-4">
               <button onClick={toggleMute} className="p-4 bg-gray-700 hover:bg-gray-600 rounded-full transition-colors">
                  <Icon icon={isMuted ? 'microphone-slash' : 'microphone'} className="w-6 h-6" />
               </button>
               <button onClick={endSession} className="p-4 bg-red-600 hover:bg-red-700 rounded-full transition-colors">
                 <Icon icon="stop" className="w-8 h-8"/>
               </button>
             </div>
          </div>
        );
      case SessionState.ENDED:
        return (
          <div className="text-center flex flex-col items-center">
            <h1 className="text-4xl md:text-5xl font-bold mb-2 text-sky-300">Session Complete</h1>
            <p className="text-lg md:text-xl text-gray-300 mb-8">Hope you feel refreshed. Well done.</p>
            <button
              onClick={restartSession}
              className="px-8 py-4 bg-sky-500 hover:bg-sky-600 text-white font-bold rounded-full text-xl transition-all transform hover:scale-105"
            >
              Start Again
            </button>
          </div>
        );
      case SessionState.ERROR:
        return (
          <div className="text-center bg-red-900/50 p-8 rounded-lg">
            <h1 className="text-3xl font-bold mb-4 text-red-300">An Error Occurred</h1>
            <p className="text-red-200 mb-6">{error}</p>
            <button
              onClick={restartSession}
              className="px-6 py-3 bg-gray-200 hover:bg-white text-gray-800 font-bold rounded-full text-lg transition-colors"
            >
              Try Again
            </button>
          </div>
        );
    }
  };

  return (
    <main className="w-screen h-screen flex items-center justify-center p-4 bg-gradient-to-br from-gray-900 to-slate-800">
      {renderContent()}
    </main>
  );
};

export default App;