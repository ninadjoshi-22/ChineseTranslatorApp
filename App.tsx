
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { translateToChinese, speakChinese } from './services/geminiService';
import { decode, decodeAudioData } from './utils/audio';
import { MicrophoneIcon, SpeakerIcon, StopIcon, LoadingSpinner } from './components/icons';

// Fix for SpeechRecognition API types which may not be in default TS DOM lib
interface SpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: (event: any) => void;
  onerror: (event: any) => void;
  onend: () => void;
}

// Add SpeechRecognition to window type
interface IWindow extends Window {
  SpeechRecognition: new () => SpeechRecognition;
  webkitSpeechRecognition: new () => SpeechRecognition;
}
declare let window: IWindow;

const App: React.FC = () => {
  const [inputText, setInputText] = useState<string>('');
  const [translatedText, setTranslatedText] = useState<string>('');
  const [originalText, setOriginalText] = useState<string>('');

  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);
  
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = 'en-US';

      recognition.onresult = (event) => {
        let interimTranscript = '';
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }
        setInputText(finalTranscript + interimTranscript);
      };

      recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        setError(`Speech recognition error: ${event.error}`);
        if(isRecording) setIsRecording(false);
      };

      recognition.onend = () => {
         if(isRecording) setIsRecording(false);
      };
      
      recognitionRef.current = recognition;
    } else {
        console.warn("Speech Recognition not supported in this browser.");
    }

    try {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    } catch(e) {
        console.error("Web Audio API is not supported in this browser.", e);
        setError("Audio playback is not supported in this browser.");
    }
  }, [isRecording]);

  const handleToggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      setIsRecording(false);
    } else {
      setInputText('');
      setTranslatedText('');
      setOriginalText('');
      setError(null);
      recognitionRef.current?.start();
      setIsRecording(true);
    }
  };

  const handleTranslate = useCallback(async () => {
    if (!inputText.trim() || isTranslating) return;

    if (isRecording) {
        recognitionRef.current?.stop();
        setIsRecording(false);
    }

    setIsTranslating(true);
    setError(null);
    setTranslatedText('');
    setOriginalText(inputText);

    try {
      const translation = await translateToChinese(inputText);
      setTranslatedText(translation);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unknown error occurred.');
    } finally {
      setIsTranslating(false);
    }
  }, [inputText, isTranslating, isRecording]);

  const handlePlayAudio = async () => {
    if (!translatedText || isSynthesizing || !audioContextRef.current) return;

    setIsSynthesizing(true);
    setError(null);
    const audioContext = audioContextRef.current;

    try {
        const base64Audio = await speakChinese(translatedText);
        const audioData = decode(base64Audio);
        const audioBuffer = await decodeAudioData(audioData, audioContext, 24000, 1);

        if (audioContext.state === 'suspended') {
            await audioContext.resume();
        }

        const source = audioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioContext.destination);
        source.start();

    } catch (err) {
        setError(err instanceof Error ? err.message : 'An unknown error occurred during audio synthesis.');
    } finally {
        setIsSynthesizing(false);
    }
  };
  
  const canTranslate = inputText.trim().length > 0 && !isTranslating;

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800 flex flex-col">
      <header className="bg-white shadow-md p-4">
        <div className="container mx-auto max-w-4xl">
            <h1 className="text-2xl md:text-3xl font-bold text-slate-700">Voice Translator to Chinese</h1>
            <p className="text-slate-500">Speak or type in any language and get the Chinese translation.</p>
        </div>
      </header>

      <main className="flex-grow container mx-auto p-4 max-w-4xl w-full">
        <div className="bg-white rounded-xl shadow-lg p-6 space-y-6">
            <div>
                <label htmlFor="input-text" className="block text-lg font-semibold mb-2 text-slate-600">
                    Your Text
                </label>
                <div className="relative">
                    <textarea
                        id="input-text"
                        rows={5}
                        className="w-full p-4 pr-16 border border-slate-300 rounded-lg focus:ring-2 focus:ring-teal-500 focus:border-teal-500 transition duration-200 resize-none"
                        placeholder="Type here or use the microphone..."
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                    />
                    <button
                        onClick={handleToggleRecording}
                        className={`absolute top-3 right-3 p-2 rounded-full transition-all duration-200 ${
                            isRecording 
                            ? 'bg-red-500 text-white ring-4 ring-red-300 animate-pulse' 
                            : 'bg-teal-500 text-white hover:bg-teal-600'
                        }`}
                        aria-label={isRecording ? 'Stop recording' : 'Start recording'}
                    >
                        {isRecording ? <StopIcon className="w-6 h-6" /> : <MicrophoneIcon className="w-6 h-6" />}
                    </button>
                </div>
            </div>

            <div className="flex justify-center">
                 <button 
                    onClick={handleTranslate}
                    disabled={!canTranslate}
                    className="flex items-center justify-center w-full md:w-auto px-8 py-3 bg-teal-600 text-white font-bold rounded-lg shadow-md hover:bg-teal-700 disabled:bg-slate-400 disabled:cursor-not-allowed transition-all duration-300 transform hover:scale-105 disabled:scale-100"
                >
                    {isTranslating ? (
                        <>
                            <LoadingSpinner className="w-6 h-6 mr-2" />
                            Translating...
                        </>
                    ) : (
                        'Translate to Chinese'
                    )}
                </button>
            </div>
        </div>

        {error && (
            <div className="mt-6 bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded-lg" role="alert">
                <strong className="font-bold">Error: </strong>
                <span className="block sm:inline">{error}</span>
            </div>
        )}

        {(translatedText || originalText) && !isTranslating && (
             <div className="mt-6 bg-white rounded-xl shadow-lg p-6 space-y-4 animate-fade-in">
                <div>
                    <h3 className="text-sm font-semibold text-slate-500 mb-1">Original</h3>
                    <p className="text-slate-700 p-3 bg-slate-100 rounded-md">{originalText}</p>
                </div>
                <div>
                    <h2 className="text-lg font-semibold text-slate-600 mb-2">Translation (中文)</h2>
                    <div className="flex items-start md:items-center justify-between gap-4 flex-col md:flex-row">
                        <p className="text-2xl font-medium text-slate-900 flex-grow p-3 bg-teal-50 rounded-md w-full">
                            {translatedText}
                        </p>
                        <button
                            onClick={handlePlayAudio}
                            disabled={isSynthesizing || !translatedText}
                            className="flex items-center gap-2 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 disabled:bg-slate-400 transition-colors w-full md:w-auto justify-center"
                            aria-label="Play audio of translation"
                        >
                            {isSynthesizing ? (
                                <>
                                  <LoadingSpinner className="w-5 h-5" />
                                  <span>Generating...</span>
                                </>
                            ) : (
                                <>
                                    <SpeakerIcon className="w-5 h-5" />
                                    <span>Speak</span>
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        )}
      </main>
      <footer className="text-center p-4 text-slate-500 text-sm">
        <p>Powered by Google Gemini API</p>
      </footer>
    </div>
  );
};

export default App;
