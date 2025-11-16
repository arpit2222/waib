import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useActor } from './useActor';
import type { UserProfile, ChatMessage } from '../backend';

export function useGetCallerUserProfile() {
  const { actor, isFetching: actorFetching } = useActor();

  const query = useQuery<UserProfile | null>({
    queryKey: ['currentUserProfile'],
    queryFn: async () => {
      if (!actor) throw new Error('Actor not available');
      return actor.getCallerUserProfile();
    },
    enabled: !!actor && !actorFetching,
    retry: false,
  });

  return {
    ...query,
    isLoading: actorFetching || query.isLoading,
    isFetched: !!actor && query.isFetched,
  };
}

export function useSaveProfileToDB() {
  const { actor } = useActor();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ bio, imageBase64 }: { bio: string; imageBase64: string }) => {
      if (!actor) throw new Error('Actor not available');
      
      // Call the backend function to save profile with bio and base64 image
      await actor.saveProfileToDB(bio, imageBase64);
    },
    onSuccess: () => {
      // Invalidate profile queries to refresh data
      queryClient.invalidateQueries({ queryKey: ['currentUserProfile'] });
      queryClient.invalidateQueries({ queryKey: ['profileDB'] });
    },
    onError: (error: any) => {
      console.error('Error saving profile to DB:', error);
      throw error;
    },
  });
}

export function useGenerateMetadata() {
  const { actor } = useActor();

  return useMutation({
    mutationFn: async (): Promise<string> => {
      if (!actor) throw new Error('Actor not available');
      
      // Call backend to generate metadata and get the URL
      const result = await actor.generateMetadata();
      
      // The backend should return a URL to the stored metadata file
      // If it returns a JSON string instead, we need to handle that
      if (!result || typeof result !== 'string') {
        throw new Error('Failed to generate metadata: Invalid response from backend');
      }
      
      // Check if the result looks like a URL or JSON
      if (result.startsWith('{') && result.includes('"name"')) {
        // Backend returned JSON string instead of URL
        throw new Error(
          'Backend returned JSON instead of URL. The generateMetadata function must store the JSON in the assets canister and return the public URL.'
        );
      }
      
      // Validate that we got a proper URL
      if (!result.startsWith('http://') && !result.startsWith('https://')) {
        throw new Error(
          'Invalid metadata URL format. Expected a public URL to the stored metadata file.'
        );
      }
      
      return result;
    },
    onError: (error: any) => {
      console.error('Error generating metadata:', error);
      throw error;
    },
  });
}

export function useGetProfileFromDB() {
  const { actor, isFetching: actorFetching } = useActor();
  const { identity } = useInternetIdentity();

  return useQuery<{ bio: string; imageUrl: string } | null>({
    queryKey: ['profileDB', identity?.getPrincipal().toString()],
    queryFn: async () => {
      if (!actor || !identity) return null;
      const principal = identity.getPrincipal();
      return actor.getProfileFromDB(principal);
    },
    enabled: !!actor && !actorFetching && !!identity,
    retry: false,
  });
}

export function useGetChatMessages() {
  const { actor, isFetching: actorFetching } = useActor();

  return useQuery<ChatMessage[]>({
    queryKey: ['chatMessages'],
    queryFn: async () => {
      if (!actor) return [];
      return actor.getChatMessages();
    },
    enabled: !!actor && !actorFetching,
    refetchInterval: 5000,
  });
}

export function useSaveChatMessage() {
  const { actor } = useActor();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (content: string) => {
      if (!actor) throw new Error('Actor not available');
      return actor.saveChatMessage(content);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['chatMessages'] });
    },
  });
}

export function usePerformRagQuery() {
  const { actor } = useActor();

  return useMutation({
    mutationFn: async (message: string): Promise<string> => {
      if (!actor) throw new Error('Actor not available');
      return actor.performRagQuery(message);
    },
  });
}

// Import useInternetIdentity for useGetProfileFromDB
import { useInternetIdentity } from './useInternetIdentity';
