import { useEffect, useState, useRef } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useInternetIdentity } from '../hooks/useInternetIdentity';
import { useGetChatMessages, useSaveChatMessage, usePerformRagQuery } from '../hooks/useQueries';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { ScrollArea } from '../components/ui/scroll-area';
import { Badge } from '../components/ui/badge';
import { MessageCircle, Send, Loader2, Bot, Terminal } from 'lucide-react';
import { toast } from 'sonner';

type LocalMessage = {
  content: string;
  sender: string;
  timestamp: number;
  isLocal?: boolean;
  isAI?: boolean;
};

type LogEntry = {
  timestamp: number;
  level: 'info' | 'success' | 'error' | 'warning';
  message: string;
  details?: string;
};

export default function DiscoverPage() {
  const navigate = useNavigate();
  const { identity } = useInternetIdentity();
  const isAuthenticated = !!identity;

  const { data: chatMessages = [], isLoading: messagesLoading } = useGetChatMessages();
  const saveChatMessageMutation = useSaveChatMessage();
  const performRagQueryMutation = usePerformRagQuery();

  const [messageInput, setMessageInput] = useState('');
  const [localMessages, setLocalMessages] = useState<LocalMessage[]>([]);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [showDebugPanel, setShowDebugPanel] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const addLog = (level: LogEntry['level'], message: string, details?: string) => {
    const logEntry: LogEntry = {
      timestamp: Date.now(),
      level,
      message,
      details,
    };
    setLogs(prev => [...prev, logEntry]);
    console.log(`[${level.toUpperCase()}] ${message}`, details || '');
  };

  useEffect(() => {
    if (!isAuthenticated) {
      navigate({ to: '/' });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    // Merge backend messages with local messages
    if (chatMessages.length > 0) {
      const backendMessages = chatMessages.map(msg => ({
        content: msg.content,
        sender: msg.sender.toString(),
        timestamp: Number(msg.timestamp),
        isLocal: false,
        isAI: false,
      }));
      setLocalMessages(prev => {
        // Remove duplicates and merge
        const allMessages = [...backendMessages, ...prev.filter(m => m.isLocal || m.isAI)];
        const uniqueMessages = allMessages.filter((msg, index, self) =>
          index === self.findIndex((m) => m.timestamp === msg.timestamp && m.content === msg.content)
        );
        return uniqueMessages.sort((a, b) => a.timestamp - b.timestamp);
      });
      addLog('success', 'Chat messages loaded from backend', `Total messages: ${chatMessages.length}`);
    }
  }, [chatMessages]);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [localMessages]);

  const handleSendMessage = async () => {
    if (!messageInput.trim()) {
      return;
    }

    const userMessage = messageInput.trim();
    addLog('info', '=== Starting chat query workflow ===', `User message: "${userMessage}"`);
    
    const newMessage: LocalMessage = {
      content: userMessage,
      sender: identity?.getPrincipal().toString() || 'You',
      timestamp: Date.now(),
      isLocal: true,
      isAI: false,
    };

    // Add user message to local state immediately
    setLocalMessages(prev => [...prev, newMessage]);
    setMessageInput('');
    addLog('info', 'User message added to chat UI');

    // Save user message to backend
    try {
      addLog('info', 'Saving user message to ICP backend...');
      const saveStartTime = Date.now();
      await saveChatMessageMutation.mutateAsync(userMessage);
      const saveDuration = Date.now() - saveStartTime;
      addLog('success', 'User message saved to backend', `Duration: ${saveDuration}ms`);
    } catch (error: any) {
      console.error('Error saving message:', error);
      toast.error('Failed to save message to backend');
      addLog('error', 'Failed to save message to backend', error.message);
    }

    // Add loading indicator for AI response
    const loadingMessage: LocalMessage = {
      content: 'Searching profiles...',
      sender: 'AI Assistant',
      timestamp: Date.now() + 1,
      isLocal: true,
      isAI: true,
    };
    setLocalMessages(prev => [...prev, loadingMessage]);
    addLog('info', 'AI processing indicator added to chat');

    // Perform RAG query
    try {
      addLog('info', 'Step 1: Calling backend performRagQuery function...');
      addLog('info', 'Backend will retrieve profiles from CAMP Network contract', 'Contract: 0xe2774816bfd5f7d6e3785db3c22f3bcdb9b33b81');
      addLog('info', 'Backend will send augmented prompt to NOSANA AI API', 'Endpoint: nos_FM7SGOHlJzKKuChrUM5gB04HUDF_gapi2Ys79spc2Sw');
      
      const ragStartTime = Date.now();
      const aiResponse = await performRagQueryMutation.mutateAsync(userMessage);
      const ragDuration = Date.now() - ragStartTime;
      
      addLog('success', 'RAG query completed successfully', `Duration: ${ragDuration}ms, Response length: ${aiResponse.length} chars`);
      addLog('info', 'AI response received', aiResponse.substring(0, 100) + (aiResponse.length > 100 ? '...' : ''));
      
      // Remove loading message and add actual AI response
      setLocalMessages(prev => {
        const withoutLoading = prev.filter(m => m.content !== 'Searching profiles...');
        return [
          ...withoutLoading,
          {
            content: aiResponse,
            sender: 'AI Assistant',
            timestamp: Date.now() + 2,
            isLocal: true,
            isAI: true,
          },
        ];
      });
      
      toast.success('AI found matching profiles!');
      addLog('success', 'AI response displayed in chat');
      addLog('info', '=== Chat query workflow completed successfully ===');
    } catch (error: any) {
      console.error('Error performing RAG query:', error);
      
      let errorDetails = error.message;
      if (error.message.includes('CAMP Network')) {
        errorDetails = 'Failed to retrieve profiles from CAMP Network contract. The contract may be unreachable or the API endpoint may be down.';
        addLog('error', 'CAMP Network contract retrieval failed', error.message);
      } else if (error.message.includes('NOSANA')) {
        errorDetails = 'Failed to get response from NOSANA AI API. The API may be unreachable or rate-limited.';
        addLog('error', 'NOSANA AI API call failed', error.message);
      } else {
        addLog('error', 'RAG query failed', error.message);
      }
      
      // Remove loading message and add error message
      setLocalMessages(prev => {
        const withoutLoading = prev.filter(m => m.content !== 'Searching profiles...');
        return [
          ...withoutLoading,
          {
            content: `Sorry, I encountered an error while searching for profiles: ${errorDetails}`,
            sender: 'AI Assistant',
            timestamp: Date.now() + 2,
            isLocal: true,
            isAI: true,
          },
        ];
      });
      
      toast.error('Failed to get AI response. Please try again.');
      addLog('warning', '=== Chat query workflow failed ===');
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  if (!isAuthenticated) {
    return null;
  }

  const currentUserPrincipal = identity?.getPrincipal().toString();

  return (
    <div className="container py-6 h-[calc(100vh-8rem)]">
      <div className="mx-auto max-w-4xl h-full flex flex-col">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold mb-2 bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
              Discover
            </h1>
            <p className="text-muted-foreground">
              Ask our AI to find profiles that match your interests
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowDebugPanel(!showDebugPanel)}
            className="gap-2"
          >
            <Terminal className="h-4 w-4" />
            {showDebugPanel ? 'Hide' : 'Show'} Debug
          </Button>
        </div>

        {/* Debug Panel */}
        {showDebugPanel && (
          <Card className="border-border/50 bg-card/50 backdrop-blur mb-4 flex-shrink-0">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Terminal className="h-4 w-4" />
                RAG Pipeline Debug Panel
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-48 w-full rounded-md border border-border/50 bg-background/50 p-4">
                {logs.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No logs yet. Send a message to start the RAG query workflow.</p>
                ) : (
                  <div className="space-y-2">
                    {logs.map((log, index) => (
                      <div key={index} className="text-xs font-mono">
                        <div className="flex items-start gap-2">
                          <Badge
                            variant={
                              log.level === 'error' ? 'destructive' :
                              log.level === 'success' ? 'default' :
                              log.level === 'warning' ? 'outline' : 'secondary'
                            }
                            className="shrink-0 mt-0.5"
                          >
                            {log.level}
                          </Badge>
                          <div className="flex-1">
                            <span className="text-muted-foreground">
                              [{new Date(log.timestamp).toLocaleTimeString()}]
                            </span>
                            <span className="ml-2">{log.message}</span>
                            {log.details && (
                              <div className="mt-1 text-muted-foreground pl-4 border-l-2 border-border/50">
                                {log.details}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
              <div className="mt-3 flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setLogs([])}
                  disabled={logs.length === 0}
                >
                  Clear Logs
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const logText = logs.map(log => 
                      `[${new Date(log.timestamp).toISOString()}] [${log.level.toUpperCase()}] ${log.message}${log.details ? '\n  ' + log.details : ''}`
                    ).join('\n');
                    navigator.clipboard.writeText(logText);
                    toast.success('Logs copied to clipboard');
                  }}
                  disabled={logs.length === 0}
                >
                  Copy Logs
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="border-border/50 bg-card/50 backdrop-blur flex-1 flex flex-col min-h-0">
          <CardHeader className="flex-shrink-0">
            <CardTitle className="flex items-center gap-2">
              <MessageCircle className="h-5 w-5" />
              AI Profile Matching
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0 flex-1 flex flex-col min-h-0">
            {/* Messages Display Area - Scrollable */}
            <div className="flex-1 overflow-hidden">
              <ScrollArea className="h-full px-6 py-4">
                {messagesLoading ? (
                  <div className="flex items-center justify-center h-full min-h-[300px]">
                    <div className="flex flex-col items-center gap-4">
                      <Loader2 className="h-8 w-8 animate-spin text-primary" />
                      <p className="text-muted-foreground">Loading messages...</p>
                    </div>
                  </div>
                ) : localMessages.length === 0 ? (
                  <div className="flex items-center justify-center h-full min-h-[300px]">
                    <div className="text-center">
                      <Bot className="h-12 w-12 mx-auto mb-4 text-muted-foreground/50" />
                      <p className="text-muted-foreground mb-2">No messages yet. Ask the AI to find profiles!</p>
                      <p className="text-sm text-muted-foreground/70">
                        Try: "Find profiles interested in blockchain technology"
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 pb-4">
                    {localMessages.map((message, index) => {
                      const isOwnMessage = message.sender === currentUserPrincipal || message.sender === 'You';
                      const isAIMessage = message.isAI;
                      
                      return (
                        <div
                          key={`${message.timestamp}-${index}`}
                          className={`flex ${isOwnMessage ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[70%] rounded-lg px-4 py-3 ${
                              isOwnMessage
                                ? 'bg-primary text-primary-foreground'
                                : isAIMessage
                                ? 'bg-accent/20 text-foreground border border-accent/30'
                                : 'bg-muted text-foreground'
                            }`}
                          >
                            <div className="flex items-baseline gap-2 mb-1">
                              {isAIMessage && (
                                <Bot className="h-3 w-3 text-accent" />
                              )}
                              <span className="text-xs font-semibold">
                                {isOwnMessage ? 'You' : isAIMessage ? 'AI Assistant' : `${message.sender.slice(0, 8)}...`}
                              </span>
                              <span className="text-xs opacity-70">
                                {new Date(message.timestamp).toLocaleTimeString([], {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="text-sm break-words whitespace-pre-wrap">{message.content}</p>
                            {message.content === 'Searching profiles...' && (
                              <Loader2 className="h-4 w-4 animate-spin mt-2 text-accent" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </ScrollArea>
            </div>

            {/* Message Input Area - Fixed at Bottom */}
            <div className="flex-shrink-0 border-t border-border/50 p-4 bg-background/50">
              <div className="flex gap-2">
                <Input
                  placeholder="Ask AI to find profiles... (e.g., 'Find developers interested in DeFi')"
                  value={messageInput}
                  onChange={(e) => setMessageInput(e.target.value)}
                  onKeyPress={handleKeyPress}
                  disabled={saveChatMessageMutation.isPending || performRagQueryMutation.isPending}
                  className="flex-1 bg-background"
                />
                <Button
                  onClick={handleSendMessage}
                  disabled={!messageInput.trim() || saveChatMessageMutation.isPending || performRagQueryMutation.isPending}
                  size="icon"
                  className="shrink-0"
                >
                  {saveChatMessageMutation.isPending || performRagQueryMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                Press Enter to send • AI will search profiles based on your query
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
