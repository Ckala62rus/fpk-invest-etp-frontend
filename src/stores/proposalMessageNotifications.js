import { defineStore } from 'pinia';
import proposalMessageNotificationsApi from '@/api/modules/proposalMessageNotifications';

export const useProposalMessageNotificationsStore = defineStore('proposalMessageNotifications', {
    state: () => ({ unreadCount: 0, items: [], timer: null }),
    actions: {
        async refresh() {
            try {
                const { data } = await proposalMessageNotificationsApi.list({ skipGlobalLoader: true });
                this.unreadCount = Number(data.data?.unread_count || 0);
                this.items = Array.isArray(data.data?.items) ? data.data.items : [];
            } catch {
                // Notifications must not interrupt the user's work.
            }
        },
        async dismiss(notificationId) {
            await proposalMessageNotificationsApi.dismiss(notificationId);
            await this.refresh();
        },
        async dismissAll() {
            await proposalMessageNotificationsApi.dismissAll();
            await this.refresh();
        },
        startPolling() {
            if (this.timer) return;
            this.refresh();
            this.timer = window.setInterval(() => {
                if (document.visibilityState === 'visible') this.refresh();
            }, 20000);
        },
        stopPolling() {
            if (this.timer) window.clearInterval(this.timer);
            this.timer = null;
        },
    },
});
