/**
 * Подписи и цвет тега фазы торгов аукциона (старт / пауза / финиш).
 *
 * @param {string|null|undefined} code pending|running|paused|finished|cancelled
 * @returns {{ label: string, tagType: 'primary'|'info'|'success'|'warning'|'danger' }}
 */
export function auctionTradeBadge(code) {
    const map = {
        pending: { label: 'Ожидает старта', tagType: 'info' },
        running: { label: 'Идут торги', tagType: 'primary' },
        paused: { label: 'На паузе', tagType: 'warning' },
        finished: { label: 'Завершён', tagType: 'success' },
        cancelled: { label: 'Отменён', tagType: 'danger' },
    };
    return map[code] || { label: code || '—', tagType: 'info' };
}

/**
 * Возвращает актуальный статус для витрины: фазу торгов для аукциона
 * или жизненный цикл процедуры для запроса предложений.
 *
 * @param {{ type?: string, status?: string, status_label?: string, auction_trade_status?: string, auction_trade_status_label?: string }} procedure
 * @returns {{ label: string, tagType: 'primary'|'info'|'success'|'warning'|'danger' }}
 */
export function procedureStatusBadge(procedure) {
    if (procedure?.type === 'auction') {
        const badge = auctionTradeBadge(procedure.auction_trade_status);
        return {
            label: procedure.auction_trade_status_label || badge.label,
            tagType: badge.tagType,
        };
    }

    const map = {
        draft: 'info',
        published: 'primary',
        accepting: 'success',
        review: 'warning',
        auction_pending: 'warning',
        in_progress: 'primary',
        completed: 'success',
        cancelled: 'danger',
    };

    return {
        label: procedure?.status_label || procedure?.status || '—',
        tagType: map[procedure?.status] || 'info',
    };
}
