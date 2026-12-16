/**
 * Подписи и цвет тега фазы торгов аукциона (старт / пауза / финиш).
 *
 * @param {string|null|undefined} code pending|running|paused|finished|cancelled
 * @returns {{ label: string, tagType: 'info'|'success'|'warning'|'danger' }}
 */
export function auctionTradeBadge(code) {
    const map = {
        pending: { label: 'Ожидает старта', tagType: 'info' },
        running: { label: 'Идут торги', tagType: 'success' },
        paused: { label: 'На паузе', tagType: 'warning' },
        finished: { label: 'Завершён', tagType: 'info' },
        cancelled: { label: 'Отменён', tagType: 'danger' },
    };
    return map[code] || { label: code || '—', tagType: 'info' };
}

/**
 * Возвращает актуальный статус для витрины: фазу торгов для аукциона
 * или жизненный цикл процедуры для запроса предложений.
 *
 * @param {{ type?: string, status?: string, status_label?: string, auction_trade_status?: string, auction_trade_status_label?: string }} procedure
 * @returns {{ label: string, tagType: 'info'|'success'|'warning'|'danger' }}
 */
export function procedureStatusBadge(procedure) {
    if (procedure?.type === 'auction') {
        const badge = auctionTradeBadge(procedure.auction_trade_status);
        return {
            label: procedure.auction_trade_status_label || badge.label,
            tagType: badge.tagType,
        };
    }

    return {
        label: procedure?.status_label || procedure?.status || '—',
        tagType: 'info',
    };
}
