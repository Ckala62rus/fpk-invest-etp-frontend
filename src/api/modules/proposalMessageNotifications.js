import apiClient, { fetchCsrfCookie } from '@/api/axios';
import urls from '@/api/urls';

const list = (config = {}) => apiClient.get(urls.proposalMessageNotifications, config);

const dismiss = async (notificationId) => {
    await fetchCsrfCookie();
    return apiClient.patch(urls.proposalMessageNotificationRead(notificationId));
};

const dismissAll = async () => {
    await fetchCsrfCookie();
    return apiClient.patch(urls.proposalMessageNotificationsReadAll);
};

const markParticipantRead = async (proposalId) => {
    await fetchCsrfCookie();
    return apiClient.patch(urls.proposalMessagesRead(proposalId));
};

const markAdminRead = async (procedureId, proposalId) => {
    await fetchCsrfCookie();
    return apiClient.patch(urls.adminProposalMessagesRead(procedureId, proposalId));
};

export default { list, dismiss, dismissAll, markParticipantRead, markAdminRead };
