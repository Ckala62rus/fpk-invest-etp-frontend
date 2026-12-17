import apiClient, { fetchCsrfCookie } from '@/api/axios';
import urls from '@/api/urls';

/**
 * Админский API КП (коммерческих предложений): список, допуск, переписка.
 */

/**
 * @param {number|string} procedureId ID ТЗП
 * @returns {Promise<import('axios').AxiosResponse>}
 */
const list = (procedureId) => apiClient.get(urls.adminProcedureProposals(procedureId));

/**
 * Создаёт КП от имени выбранного контрагента.
 * @param {number|string} procedureId ID ТЗП
 * @param {Record<string, unknown>} payload Данные КП и ID контрагента
 * @returns {Promise<import('axios').AxiosResponse>}
 */
const create = async (procedureId, payload) => {
    await fetchCsrfCookie();
    return apiClient.post(urls.adminCreateProcedureProposal(procedureId), payload);
};

/**
 * @param {number|string} procedureId ID ТЗП
 * @param {number|string} proposalId ID КП
 * @returns {Promise<import('axios').AxiosResponse>}
 */
const show = (procedureId, proposalId) => apiClient.get(urls.adminProcedureProposal(procedureId, proposalId));

/**
 * Фиксирует решение о допуске или отклонении КП.
 * @param {number|string} procedureId ID ТЗП
 * @param {number|string} proposalId ID КП
 * @param {{ decision: 'admit'|'reject', reason: string, clarification_deadline?: string|null }} payload Решение
 * @returns {Promise<import('axios').AxiosResponse>}
 */
const decideAdmission = async (procedureId, proposalId, payload) => {
    await fetchCsrfCookie();
    return apiClient.post(urls.adminProposalAdmissionDecision(procedureId, proposalId), payload);
};

/**
 * @param {number|string} procedureId ID ТЗП
 * @param {number|string} proposalId ID КП
 * @returns {Promise<import('axios').AxiosResponse>}
 */
const listMessages = (procedureId, proposalId, config = {}) => apiClient.get(
    urls.adminProposalMessages(procedureId, proposalId),
    config,
);

/**
 * @param {number|string} procedureId ID ТЗП
 * @param {number|string} proposalId ID КП
 * @param {Record<string, unknown>} payload Текст / уточнение
 * @returns {Promise<import('axios').AxiosResponse>}
 */
const sendMessage = async (procedureId, proposalId, payload) => {
    await fetchCsrfCookie();
    return apiClient.post(urls.adminProposalMessages(procedureId, proposalId), payload);
};

/**
 * Загружает документ к КП от имени контрагента.
 * @param {number|string} procedureId ID ТЗП
 * @param {number|string} proposalId ID КП
 * @param {File} file Файл документа
 * @returns {Promise<import('axios').AxiosResponse>}
 */
const uploadDocument = async (procedureId, proposalId, file) => {
    await fetchCsrfCookie();
    const formData = new FormData();
    formData.append('document', file);
    return apiClient.post(urls.adminProposalDocuments(procedureId, proposalId), formData);
};

/**
 * Скачать / открыть документ КП (blob). Доступно после дедлайна приёма.
 * @param {number|string} procedureId ID ТЗП
 * @param {number|string} proposalId ID КП
 * @param {number|string} documentId ID файла
 * @param {{ inline?: boolean }} [options] inline — просмотр PDF
 * @returns {Promise<import('axios').AxiosResponse<Blob>>}
 */
const downloadDocument = (procedureId, proposalId, documentId, options = {}) => apiClient.get(
    urls.adminProposalDocumentDownload(procedureId, proposalId, documentId),
    {
        responseType: 'blob',
        params: options.inline ? { inline: 1 } : undefined,
        skipGlobalLoader: true,
    },
);

export default {
    list,
    create,
    show,
    decideAdmission,
    listMessages,
    sendMessage,
    uploadDocument,
    downloadDocument,
};
