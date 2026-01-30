import React, { useState, useEffect, useCallback } from 'react';
import {
  Card,
  CardBody,
  CardHeader,
  Button,
  Input,
  Progress,
  Switch
} from "@heroui/react";
import {
  BoltIcon,
  PlayIcon,
  StopIcon,
  ArrowPathIcon,
  CheckCircleIcon,
  ExclamationCircleIcon,
  VideoCameraIcon,
  BookOpenIcon,
  DocumentTextIcon
} from "@heroicons/react/24/solid";
import type { ProcessingProgress, CourseItem } from '../api/types';

interface CourseInfo {
  courseId: string;
  totalItems: number;
  videos: number;
  readings: number;
  assignments: number;
  items: CourseItem[];
}

function App(): React.ReactElement {
  const [slug, setSlug] = useState('');
  const [courseInfo, setCourseInfo] = useState<CourseInfo | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<ProcessingProgress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [autoStart, setAutoStart] = useState(false);

  // Load current slug and check authentication
  useEffect(() => {
    chrome.storage.local.get(['currentSlug', 'autoStart'], (result) => {
      if (result.autoStart !== undefined) {
        setAutoStart(result.autoStart);
      }

      if (result.currentSlug) {
        setSlug(result.currentSlug);
        setTimeout(() => {
          autoFetchCourseInfo(result.currentSlug);
        }, 300);
      }
    });

    chrome.runtime.sendMessage({ type: 'GET_PROGRESS' }, (response) => {
      if (response?.success && response.data) {
        setIsProcessing(response.data.isProcessing);
        setProgress(response.data.progress);
      }
    });

    checkAuth();
  }, []);

  // Listen for progress updates
  useEffect(() => {
    const listener = (message: { type: string; payload: unknown }) => {
      if (message.type === 'PROGRESS_UPDATE') {
        setProgress(message.payload as ProcessingProgress);
        setIsProcessing(true);
      } else if (message.type === 'PROCESSING_COMPLETE') {
        setIsProcessing(false);
        setProgress(message.payload as ProcessingProgress);
        setMessage('Processing completed!');
      } else if (message.type === 'ERROR') {
        setIsProcessing(false);
        setError(message.payload as string);
      }
    };

    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, []);

  const checkAuth = useCallback(async () => {
    try {
      const response = await chrome.runtime.sendMessage({ type: 'GET_USER_ID' });
      setIsAuthenticated(response?.success === true);
    } catch {
      setIsAuthenticated(false);
    }
  }, []);

  const autoFetchCourseInfo = useCallback(async (courseSlug: string) => {
    if (!courseSlug.trim() || isProcessing || courseInfo) return;

    setIsLoading(true);
    setError(null);

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'GET_COURSE_INFO',
        payload: { slug: courseSlug.trim() },
      });

      if (response?.success) {
        setCourseInfo(response.data);
        setIsAuthenticated(true);
        setMessage('✓ Course info loaded automatically!');
        setTimeout(() => setMessage(null), 3000);

        if (autoStart) {
          setTimeout(() => {
            startProcessing();
          }, 1000);
        }
      } else {
        console.log('[Skipera] Auto-fetch failed:', response?.error);
      }
    } catch (err) {
      console.log('[Skipera] Auto-fetch error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [isProcessing, courseInfo, autoStart]);

  const fetchCourseInfo = useCallback(async () => {
    if (!slug.trim()) {
      setError('Please enter a course slug');
      return;
    }

    setIsLoading(true);
    setError(null);
    setCourseInfo(null);
    setMessage(null);

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'GET_COURSE_INFO',
        payload: { slug: slug.trim() },
      });

      if (response?.success) {
        setCourseInfo(response.data);
        setIsAuthenticated(true);
      } else {
        setError(response?.error || 'Failed to fetch course info');
        if (response?.error?.includes('authenticate') || response?.error?.includes('logged in')) {
          setIsAuthenticated(false);
        }
      }
    } catch (err) {
      setError('Failed to communicate with extension. Make sure you are on a Coursera page.');
    } finally {
      setIsLoading(false);
    }
  }, [slug]);

  const startProcessing = useCallback(async () => {
    if (!courseInfo) {
      setError('Please fetch course info first');
      return;
    }

    setError(null);
    setMessage(null);

    const itemsToProcess = courseInfo.items.filter(
      item => item.contentSummary.typeName === 'lecture' ||
        item.contentSummary.typeName === 'supplement' ||
        item.contentSummary.typeName === 'ungradedAssignment'
    );

    if (itemsToProcess.length === 0) {
      setError('No videos or readings to process');
      return;
    }

    try {
      const response = await chrome.runtime.sendMessage({
        type: 'START_PROCESSING',
        payload: { slug: slug.trim(), items: itemsToProcess },
      });

      if (response?.success) {
        setIsProcessing(true);
      } else {
        setError(response?.error || 'Failed to start processing');
      }
    } catch (err) {
      setError('Failed to start processing');
    }
  }, [slug, courseInfo]);

  const stopProcessing = useCallback(async () => {
    try {
      await chrome.runtime.sendMessage({ type: 'STOP_PROCESSING' });
      setIsProcessing(false);
      setMessage('Processing stopped');
    } catch (err) {
      setError('Failed to stop processing');
    }
  }, []);

  const progressPercentage = progress
    ? Math.round((progress.completed + progress.failed) / progress.total * 100)
    : 0;

  return (
    <div className="p-6 flex flex-col min-h-full gap-6">
      {/* Header */}
      <div className="flex items-center gap-4 border-b border-neon-green/30 pb-4">
        <div className="w-12 h-12 bg-black border-2 border-neon-green rounded-xl flex items-center justify-center shadow-[0_0_15px_rgba(57,255,20,0.3)]">
          <BoltIcon className="w-8 h-8 text-neon-green" />
        </div>
        <div>
          <h1 className="text-2xl font-bold bg-gradient-to-r from-neon-green to-neon-cyan bg-clip-text text-transparent">
            Skipera
          </h1>
          <p className="text-xs text-neon-cyan uppercase tracking-wider">Auto-complete System</p>
        </div>
      </div>

      {/* Auth Status */}
      {isAuthenticated === false && (
        <Card className="bg-red-500/10 border-red-500/30 border">
          <CardBody className="py-3 px-4 flex flex-row items-center gap-2">
            <ExclamationCircleIcon className="w-5 h-5 text-red-500" />
            <p className="text-xs text-red-400">Not authenticated. Please log in to Coursera.</p>
          </CardBody>
        </Card>
      )}

      {isAuthenticated === true && (
        <Card className="bg-neon-green/10 border-neon-green/30 border">
          <CardBody className="py-2 px-3 flex flex-row items-center gap-2">
            <CheckCircleIcon className="w-4 h-4 text-neon-green" />
            <p className="text-xs text-neon-green">Connected to Coursera System</p>
          </CardBody>
        </Card>
      )}

      {/* Error Message */}
      {error && (
        <Card className="bg-red-500/10 border-red-500/50 border shadow-lg shadow-red-500/10">
          <CardBody className="py-3 px-4 flex flex-row items-center gap-2">
            <ExclamationCircleIcon className="w-5 h-5 text-red-500" />
            <p className="text-sm text-red-400 font-semibold">{error}</p>
          </CardBody>
        </Card>
      )}

      {/* Course Info */}
      <Card className="bg-zinc-900/50 border border-zinc-800 shadow-xl">
        <CardHeader className="px-4 pt-4 pb-0 flex-col items-start">
          <p className="text-tiny uppercase font-bold text-zinc-400">Target Course</p>
          <div className="flex w-full gap-2 items-center mt-1">
            <Input
              value={slug}
              onValueChange={setSlug}
              placeholder="course-slug-here"
              size="sm"
              variant="bordered"
              classNames={{
                inputWrapper: "border-zinc-700 bg-zinc-900 hover:border-neon-cyan group-data-[focus=true]:border-neon-cyan",
                input: "text-neon-cyan font-mono"
              }}
            />
            <Button
              isIconOnly
              variant="flat"
              color="primary"
              aria-label="Reload"
              onClick={() => !isLoading && !isProcessing && fetchCourseInfo()}
              isLoading={isLoading}
              className="bg-neon-green/20 text-neon-green"
            >
              <ArrowPathIcon className="w-5 h-5" />
            </Button>
          </div>
        </CardHeader>

        {courseInfo && (
          <CardBody className="px-4 py-4">
            <div className="grid grid-cols-3 gap-2 mb-4">
              <div className="flex flex-col items-center p-2 rounded-lg bg-zinc-800/50 border border-zinc-700/50">
                <VideoCameraIcon className="w-5 h-5 text-neon-magenta mb-1" />
                <span className="text-lg font-bold text-white">{courseInfo.videos}</span>
                <span className="text-[10px] uppercase text-zinc-500">Videos</span>
              </div>
              <div className="flex flex-col items-center p-2 rounded-lg bg-zinc-800/50 border border-zinc-700/50">
                <BookOpenIcon className="w-5 h-5 text-neon-cyan mb-1" />
                <span className="text-lg font-bold text-white">{courseInfo.readings}</span>
                <span className="text-[10px] uppercase text-zinc-500">Readings</span>
              </div>
              <div className="flex flex-col items-center p-2 rounded-lg bg-zinc-800/50 border border-zinc-700/50">
                <DocumentTextIcon className="w-5 h-5 text-neon-green mb-1" />
                <span className="text-lg font-bold text-white">{courseInfo.assignments}</span>
                <span className="text-[10px] uppercase text-zinc-500">Tasks</span>
              </div>
            </div>

            <div className="flex items-center justify-between bg-zinc-900 p-2 rounded-lg border border-zinc-800">
              <span className="text-xs text-zinc-400 ml-1">Auto-start on load</span>
              <Switch
                size="sm"
                isSelected={autoStart}
                onValueChange={(val) => {
                  setAutoStart(val);
                  chrome.storage.local.set({ autoStart: val });
                }}
                color="secondary"
              />
            </div>
          </CardBody>
        )}
      </Card>

      {/* Progress */}
      {progress && (
        <Card className="bg-zinc-900/80 border border-neon-magenta/50 shadow-[0_0_20px_rgba(255,0,255,0.1)]">
          <CardBody className="p-4">
            <div className="flex justify-between items-end mb-2">
              <div className="flex flex-col">
                <span className="text-3xl font-bold text-neon-magenta drop-shadow-[0_0_5px_rgba(255,0,255,0.5)]">
                  {progressPercentage}%
                </span>
                <span className="text-xs text-zinc-400 uppercase">System Progress</span>
              </div>
              <div className="text-right">
                <span className="text-lg font-mono text-white">{progress.completed}</span>
                <span className="text-sm text-zinc-500">/{progress.total}</span>
              </div>
            </div>

            <Progress
              aria-label="Progress"
              value={progressPercentage}
              className="max-w-md"
              color="secondary"
              size="sm"
              classNames={{
                indicator: "bg-gradient-to-r from-neon-magenta to-neon-cyan"
              }}
            />

            {progress.current && (
              <p className="mt-3 text-xs text-zinc-400 truncate font-mono">
                Running: <span className="text-neon-cyan">{progress.current}</span>
              </p>
            )}

            {progress.failed > 0 && (
              <div className="mt-2 flex items-center gap-1 text-red-500">
                <ExclamationCircleIcon className="w-3 h-3" />
                <span className="text-xs font-bold">{progress.failed} Failures Detected</span>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Actions */}
      <div className="mt-auto">
        {isProcessing ? (
          <Button
            color="danger"
            variant="shadow"
            onClick={stopProcessing}
            className="w-full font-bold uppercase tracking-widest"
            startContent={<StopIcon className="w-5 h-5" />}
          >
            Abort Process
          </Button>
        ) : (
          <Button
            color="primary"
            variant="shadow"
            onClick={startProcessing}
            isDisabled={!courseInfo}
            className="w-full font-bold uppercase tracking-widest bg-gradient-to-r from-neon-green to-neon-cyan text-black"
            startContent={<PlayIcon className="w-5 h-5" />}
          >
            Initiate Sequence
          </Button>
        )}
      </div>

    </div>
  );
}

export default App;
