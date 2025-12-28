import { useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Layout } from '@/components/layout/Layout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { ChevronLeft, MessageSquarePlus, Send, User, Search } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';

interface Conversation {
  id: string;
  other_user_id: string;
  other_user_name: string;
  last_message: string;
  last_message_time: string;
  unread_count: number;
}

interface Message {
  id: string;
  sender_id: string;
  receiver_id: string;
  content: string;
  is_read: boolean;
  created_at: string;
}

interface SearchUser {
  user_id: string;
  full_name: string;
}

export default function Messages() {
  const { user, userRole, loading } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isOtherUserTyping, setIsOtherUserTyping] = useState(false);

  // New message dialog state
  const [isNewMessageOpen, setIsNewMessageOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<SearchUser[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recipientHandled = useRef(false);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const presenceChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      navigate('/auth');
    }
  }, [user, loading, navigate]);

  useEffect(() => {
    if (user) {
      fetchConversations();
      subscribeToMessages();
    }
  }, [user]);

  // Handle recipient query parameter
  useEffect(() => {
    const recipientId = searchParams.get('recipient');
    if (recipientId && user && !loadingConversations && !recipientHandled.current) {
      recipientHandled.current = true;
      handleRecipientFromUrl(recipientId);
      // Clear the query param from URL
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, user, loadingConversations]);

  const handleRecipientFromUrl = async (recipientId: string) => {
    // Check if conversation already exists
    const existingConv = conversations.find(c => c.other_user_id === recipientId);
    
    if (existingConv) {
      handleSelectConversation(existingConv);
    } else {
      // Fetch the recipient's profile to get their name
      try {
        const { data: profile } = await supabase
          .from('profiles')
          .select('user_id, full_name')
          .eq('user_id', recipientId)
          .maybeSingle();

        if (profile) {
          // Create a new conversation entry
          const newConv: Conversation = {
            id: profile.user_id,
            other_user_id: profile.user_id,
            other_user_name: profile.full_name,
            last_message: '',
            last_message_time: new Date().toISOString(),
            unread_count: 0,
          };
          setSelectedConversation(newConv);
          setMessages([]);
        }
      } catch (error) {
        console.error('Error fetching recipient profile:', error);
      }
    }
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const subscribeToMessages = () => {
    const channel = supabase
      .channel('messages-realtime')
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
        },
        (payload) => {
          const newMsg = payload.new as Message;
          if (newMsg.sender_id === user?.id || newMsg.receiver_id === user?.id) {
            // Refresh conversations to update last message
            fetchConversations();

            // If this message is for the current conversation, add it (but prevent duplicates)
            if (
              selectedConversation &&
              (newMsg.sender_id === selectedConversation.other_user_id ||
                newMsg.receiver_id === selectedConversation.other_user_id)
            ) {
              setMessages((prev) => {
                // Check if message already exists (from optimistic update)
                const exists = prev.some((m) => m.id === newMsg.id || m.content === newMsg.content && m.sender_id === newMsg.sender_id && Math.abs(new Date(m.created_at).getTime() - new Date(newMsg.created_at).getTime()) < 5000);
                if (exists) return prev;
                return [...prev, newMsg];
              });
            }
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  };

  const fetchConversations = async () => {
    try {
      // Get all messages for this user
      const { data: allMessages, error } = await supabase
        .from('messages')
        .select('*')
        .or(`sender_id.eq.${user!.id},receiver_id.eq.${user!.id}`)
        .order('created_at', { ascending: false });

      if (error) throw error;

      // Group by conversation partner
      const conversationMap = new Map<string, { messages: Message[]; unread: number }>();

      for (const msg of allMessages || []) {
        const partnerId = msg.sender_id === user!.id ? msg.receiver_id : msg.sender_id;

        if (!conversationMap.has(partnerId)) {
          conversationMap.set(partnerId, { messages: [], unread: 0 });
        }

        const conv = conversationMap.get(partnerId)!;
        conv.messages.push(msg);

        if (msg.receiver_id === user!.id && !msg.is_read) {
          conv.unread++;
        }
      }

      // Fetch user names for conversation partners
      const partnerIds = Array.from(conversationMap.keys());
      const { data: profiles } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .in('user_id', partnerIds);

      const profileMap = new Map(profiles?.map((p) => [p.user_id, p.full_name]) || []);

      // Build conversation list
      const convList: Conversation[] = [];

      for (const [partnerId, data] of conversationMap.entries()) {
        const lastMsg = data.messages[0];
        convList.push({
          id: partnerId,
          other_user_id: partnerId,
          other_user_name: profileMap.get(partnerId) || 'User',
          last_message: lastMsg.content,
          last_message_time: lastMsg.created_at,
          unread_count: data.unread,
        });
      }

      setConversations(convList);
    } catch (error) {
      console.error('Error fetching conversations:', error);
    } finally {
      setLoadingConversations(false);
    }
  };

  const fetchMessages = async (otherUserId: string) => {
    setLoadingMessages(true);

    try {
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .or(
          `and(sender_id.eq.${user!.id},receiver_id.eq.${otherUserId}),and(sender_id.eq.${otherUserId},receiver_id.eq.${user!.id})`
        )
        .order('created_at', { ascending: true });

      if (error) throw error;

      setMessages(data || []);

      // Mark messages as read
      await supabase
        .from('messages')
        .update({ is_read: true })
        .eq('sender_id', otherUserId)
        .eq('receiver_id', user!.id);

      // Update conversation unread count
      setConversations((prev) =>
        prev.map((c) =>
          c.other_user_id === otherUserId ? { ...c, unread_count: 0 } : c
        )
      );
    } catch (error) {
      console.error('Error fetching messages:', error);
      toast.error('Failed to load messages');
    } finally {
      setLoadingMessages(false);
    }
  };

  const handleSelectConversation = (conversation: Conversation) => {
    // Cleanup previous presence channel
    if (presenceChannelRef.current) {
      supabase.removeChannel(presenceChannelRef.current);
    }
    
    setSelectedConversation(conversation);
    setIsOtherUserTyping(false);
    fetchMessages(conversation.other_user_id);
    
    // Set up presence channel for typing indicators
    setupTypingPresence(conversation.other_user_id);
  };

  const setupTypingPresence = (otherUserId: string) => {
    if (!user) return;
    
    // Create a unique channel for this conversation pair
    const conversationKey = [user.id, otherUserId].sort().join('-');
    const channel = supabase.channel(`typing:${conversationKey}`);
    
    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        // Check if other user is typing
        const otherUserPresence = Object.values(state).flat().find(
          (presence: any) => presence.user_id === otherUserId && presence.is_typing
        );
        setIsOtherUserTyping(!!otherUserPresence);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({ user_id: user.id, is_typing: false });
        }
      });
    
    presenceChannelRef.current = channel;
  };

  const handleTyping = () => {
    if (!presenceChannelRef.current || !user) return;
    
    // Update presence to show typing
    presenceChannelRef.current.track({ user_id: user.id, is_typing: true });
    
    // Clear existing timeout
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }
    
    // Set timeout to stop typing indicator after 2 seconds of no input
    typingTimeoutRef.current = setTimeout(() => {
      presenceChannelRef.current?.track({ user_id: user.id, is_typing: false });
    }, 2000);
  };

  // Cleanup presence channel on unmount
  useEffect(() => {
    return () => {
      if (presenceChannelRef.current) {
        supabase.removeChannel(presenceChannelRef.current);
      }
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, []);

  const handleSendMessage = async () => {
    if (!newMessage.trim() || !selectedConversation || isSending) return;

    const messageContent = newMessage.trim();
    setNewMessage('');
    setIsSending(true);

    // Optimistically add the message to the UI immediately
    const optimisticMessage: Message = {
      id: crypto.randomUUID(),
      sender_id: user!.id,
      receiver_id: selectedConversation.other_user_id,
      content: messageContent,
      is_read: false,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, optimisticMessage]);

    // Stop typing indicator when message is sent
    if (presenceChannelRef.current && user) {
      presenceChannelRef.current.track({ user_id: user.id, is_typing: false });
    }
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
    }

    try {
      const { error } = await supabase.from('messages').insert({
        sender_id: user!.id,
        receiver_id: selectedConversation.other_user_id,
        content: messageContent,
      });

      if (error) throw error;
      
      // Refresh conversations to update last message
      fetchConversations();
    } catch (error) {
      console.error('Error sending message:', error);
      toast.error('Failed to send message');
      // Remove the optimistic message on error
      setMessages((prev) => prev.filter((m) => m.id !== optimisticMessage.id));
      setNewMessage(messageContent);
    } finally {
      setIsSending(false);
    }
  };

  const handleSearchUsers = async (query: string) => {
    setSearchQuery(query);
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      // Search profiles that are not the current user
      const { data, error } = await supabase
        .from('profiles')
        .select('user_id, full_name')
        .neq('user_id', user!.id)
        .ilike('full_name', `%${query}%`)
        .limit(10);

      if (error) throw error;
      setSearchResults(data || []);
    } catch (error) {
      console.error('Error searching users:', error);
    } finally {
      setIsSearching(false);
    }
  };

  const handleStartConversation = (selectedUser: SearchUser) => {
    // Check if conversation already exists
    const existingConv = conversations.find(
      (c) => c.other_user_id === selectedUser.user_id
    );

    if (existingConv) {
      handleSelectConversation(existingConv);
    } else {
      // Create a new conversation entry
      const newConv: Conversation = {
        id: selectedUser.user_id,
        other_user_id: selectedUser.user_id,
        other_user_name: selectedUser.full_name,
        last_message: '',
        last_message_time: new Date().toISOString(),
        unread_count: 0,
      };
      setSelectedConversation(newConv);
      setMessages([]);
    }

    setIsNewMessageOpen(false);
    setSearchQuery('');
    setSearchResults([]);
  };

  if (loading || loadingConversations) {
    return (
      <Layout showFooter={false}>
        <div className="flex min-h-[60vh] items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout showFooter={false}>
      <div className="container mx-auto h-[calc(100vh-4rem)] px-4 py-4">
        <div className="flex h-full gap-4">
          {/* Conversations List */}
          <Card className={cn(
            'w-full flex-shrink-0 md:w-80',
            selectedConversation && 'hidden md:block'
          )}>
            <CardContent className="h-full p-0">
              <div className="flex items-center justify-between border-b p-4">
                <h2 className="font-heading font-semibold">Messages</h2>
                <Dialog open={isNewMessageOpen} onOpenChange={setIsNewMessageOpen}>
                  <DialogTrigger asChild>
                    <Button size="icon" variant="ghost">
                      <MessageSquarePlus className="h-5 w-5" />
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>New Message</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4">
                      <div className="relative">
                        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          placeholder="Search by name..."
                          value={searchQuery}
                          onChange={(e) => handleSearchUsers(e.target.value)}
                          className="pl-9"
                        />
                      </div>
                      <ScrollArea className="max-h-64">
                        {isSearching ? (
                          <div className="flex items-center justify-center py-4">
                            <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                          </div>
                        ) : searchResults.length > 0 ? (
                          <div className="space-y-1">
                            {searchResults.map((result) => (
                              <button
                                key={result.user_id}
                                onClick={() => handleStartConversation(result)}
                                className="flex w-full items-center gap-3 rounded-md p-2 text-left transition-colors hover:bg-muted"
                              >
                                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10 text-primary">
                                  <User className="h-4 w-4" />
                                </div>
                                <span className="font-medium">{result.full_name}</span>
                              </button>
                            ))}
                          </div>
                        ) : searchQuery ? (
                          <p className="py-4 text-center text-sm text-muted-foreground">
                            No users found
                          </p>
                        ) : (
                          <p className="py-4 text-center text-sm text-muted-foreground">
                            Type a name to search
                          </p>
                        )}
                      </ScrollArea>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>

              {conversations.length === 0 ? (
                <div className="p-4 text-center text-muted-foreground">
                  <p>No conversations yet</p>
                  <p className="text-sm">
                    Start a new message using the button above
                  </p>
                </div>
              ) : (
                <ScrollArea className="h-[calc(100%-60px)]">
                  {conversations.map((conversation) => (
                    <button
                      key={conversation.id}
                      onClick={() => handleSelectConversation(conversation)}
                      className={cn(
                        'flex w-full items-start gap-3 border-b p-4 text-left transition-colors hover:bg-muted/50',
                        selectedConversation?.id === conversation.id && 'bg-muted'
                      )}
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                        <User className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between">
                          <p className="truncate font-medium">
                            {conversation.other_user_name}
                          </p>
                          {conversation.unread_count > 0 && (
                            <span className="ml-2 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs text-primary-foreground">
                              {conversation.unread_count}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-sm text-muted-foreground">
                          {conversation.last_message}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {format(new Date(conversation.last_message_time), 'MMM d, h:mm a')}
                        </p>
                      </div>
                    </button>
                  ))}
                </ScrollArea>
              )}
            </CardContent>
          </Card>

          {/* Messages Area */}
          <Card className={cn(
            'hidden flex-1 md:flex',
            selectedConversation && 'flex'
          )}>
            <CardContent className="flex h-full w-full flex-col p-0">
              {selectedConversation ? (
                <>
                  {/* Header */}
                  <div className="flex items-center gap-3 border-b p-4">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="md:hidden"
                      onClick={() => setSelectedConversation(null)}
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </Button>
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <User className="h-5 w-5" />
                    </div>
                    <span className="font-semibold">
                      {selectedConversation.other_user_name}
                    </span>
                  </div>

                  {/* Messages */}
                  <ScrollArea className="flex-1 p-4">
                    {loadingMessages ? (
                      <div className="flex items-center justify-center py-8">
                        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                      </div>
                    ) : messages.length === 0 ? (
                      <p className="text-center text-muted-foreground">
                        No messages yet. Start the conversation!
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {messages.map((message) => {
                          const isOwn = message.sender_id === user?.id;

                          return (
                            <div
                              key={message.id}
                              className={cn(
                                'flex',
                                isOwn ? 'justify-end' : 'justify-start'
                              )}
                            >
                              <div
                                className={cn(
                                  'max-w-[80%] rounded-2xl px-4 py-2',
                                  isOwn
                                    ? 'bg-primary text-primary-foreground'
                                    : 'bg-muted'
                                )}
                              >
                                <p className="break-words">{message.content}</p>
                                <p
                                  className={cn(
                                    'mt-1 text-xs',
                                    isOwn
                                      ? 'text-primary-foreground/70'
                                      : 'text-muted-foreground'
                                  )}
                                >
                                  {format(new Date(message.created_at), 'h:mm a')}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                        {/* Typing Indicator */}
                        {isOtherUserTyping && (
                          <div className="flex justify-start">
                            <div className="flex items-center gap-1 rounded-2xl bg-muted px-4 py-2">
                              <div className="flex gap-1">
                                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.3s]" />
                                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60 [animation-delay:-0.15s]" />
                                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground/60" />
                              </div>
                            </div>
                          </div>
                        )}
                        <div ref={messagesEndRef} />
                      </div>
                    )}
                  </ScrollArea>

                  {/* Input */}
                  <div className="border-t p-4">
                    <div className="flex gap-2">
                      <Input
                        value={newMessage}
                        onChange={(e) => {
                          setNewMessage(e.target.value);
                          handleTyping();
                        }}
                        placeholder="Type a message..."
                        onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                        disabled={isSending}
                        maxLength={1000}
                      />
                      <Button
                        onClick={handleSendMessage}
                        disabled={!newMessage.trim() || isSending}
                      >
                        <Send className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="flex h-full items-center justify-center text-muted-foreground">
                  Select a conversation to start messaging
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </Layout>
  );
}
