import { notificationsService } from '@/services/notifications.service';
import { useQuery } from '@tanstack/react-query';

export const notificationKeys = {
  unreadCount: ['notifications', 'unread-count'] as const,
};

export function useUnreadNotificationCount() {
  const query = useQuery({
    queryKey: notificationKeys.unreadCount,
    queryFn: async () => {
      const response = await notificationsService.unreadNotificationsCount();
      return response.data?.unreadCount ?? 0;
    },
    staleTime: 30 * 1000,
    refetchOnWindowFocus: false,
    refetchInterval: 60 * 1000,
  });

  return {
    count: query.data ?? 0,
    isLoading: query.isLoading,
    refetch: query.refetch,
  };
}
