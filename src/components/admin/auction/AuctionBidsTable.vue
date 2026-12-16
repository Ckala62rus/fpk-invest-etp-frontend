<script setup>
import { computed, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import adminAuctionApi from '@/api/modules/adminAuction';
import { formatDateTime } from '@/helpers/format';

const props = defineProps({
    procedureId: { type: [Number, String], required: true },
    lots: { type: Array, default: () => [] },
    canWrite: { type: Boolean, default: false },
});

const selectedLotId = ref('all');
const bids = ref([]);
const loading = ref(false);
const cancelReason = ref('');
const cancelBidId = ref(null);
const cancelVisible = ref(false);

const selectedLots = computed(() => selectedLotId.value === 'all'
    ? props.lots
    : props.lots.filter((lot) => String(lot.id) === String(selectedLotId.value)));

const bidRows = computed(() => bids.value.map((bid) => ({
    ...bid,
    lotName: bid.lot?.name
        || props.lots.find((lot) => String(lot.id) === String(bid.lot_id))?.name
        || `Лот #${bid.lot_id}`,
})));

async function loadBids() {
    if (!props.procedureId || !selectedLots.value.length) {
        bids.value = [];
        return;
    }

    loading.value = true;
    try {
        const responses = await Promise.all(selectedLots.value.map(async (lot) => {
            const { data } = await adminAuctionApi.listLotBids(props.procedureId, lot.id);
            return Array.isArray(data.data) ? data.data : [];
        }));
        bids.value = responses.flat().sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    } catch (e) {
        bids.value = [];
        ElMessage.error(e?.response?.data?.message || 'Ошибка загрузки ставок');
    } finally {
        loading.value = false;
    }
}

function openCancel(bidId) {
    cancelBidId.value = bidId;
    cancelReason.value = '';
    cancelVisible.value = true;
}

async function submitCancel() {
    try {
        await adminAuctionApi.cancelBid(props.procedureId, cancelBidId.value, { reason: cancelReason.value });
        cancelVisible.value = false;
        ElMessage.success('Ставка отменена');
        await loadBids();
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Ошибка отмены');
    }
}

watch(() => props.procedureId, () => { selectedLotId.value = 'all'; }, { immediate: true });
watch(() => [props.procedureId, props.lots], loadBids, { immediate: true, deep: true });
watch(selectedLotId, loadBids);
</script>

<template>
  <section class="auction-detail-section">
    <div class="section-heading bids-heading">
      <div>
        <p class="eyebrow">Журнал торгов</p>
        <h2>Ставки</h2>
        <p class="section-note">Все ставки и контакты их авторов доступны только администраторам.</p>
      </div>
      <el-select v-model="selectedLotId" class="lot-filter" aria-label="Фильтр ставок по лоту">
        <el-option label="Все лоты" value="all" />
        <el-option v-for="lot in lots" :key="lot.id" :label="`${lot.name} (#${lot.id})`" :value="lot.id" />
      </el-select>
    </div>

    <div class="table-scroll">
      <el-table v-loading="loading" :data="bidRows" size="small" empty-text="Нет ставок" class="details-table">
        <el-table-column prop="id" label="ID" width="72" />
        <el-table-column prop="lotName" label="Лот" min-width="150" />
        <el-table-column prop="amount" label="Сумма" width="110" />
        <el-table-column label="Статус" width="130">
          <template #default="{ row }">
            <el-tag v-if="row.is_lot_winner" type="success" effect="dark" size="small">Победитель</el-tag>
            <el-tag v-else-if="row.is_cancelled" type="info" size="small">Отменена</el-tag>
            <span v-else>—</span>
          </template>
        </el-table-column>
        <el-table-column label="ИНН" width="130">
          <template #default="{ row }">{{ row.user?.inn || '—' }}</template>
        </el-table-column>
        <el-table-column label="Организация / ФИО" min-width="180">
          <template #default="{ row }">{{ row.user?.organization_name || '—' }}</template>
        </el-table-column>
        <el-table-column label="Email" min-width="180">
          <template #default="{ row }">{{ row.user?.email || '—' }}</template>
        </el-table-column>
        <el-table-column label="Время" width="170">
          <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column v-if="canWrite" label="" width="110" fixed="right">
          <template #default="{ row }">
            <el-button v-if="!row.is_cancelled" link type="danger" @click="openCancel(row.id)">Отменить</el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-dialog v-model="cancelVisible" title="Отмена ставки" width="420px">
      <el-input v-model="cancelReason" type="textarea" :rows="3" placeholder="Причина" />
      <template #footer>
        <el-button @click="cancelVisible = false">Отмена</el-button>
        <el-button type="danger" @click="submitCancel">Отменить ставку</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
  .bids-heading { align-items: end; }
  .lot-filter { width: min(100%, 290px); }
  .table-scroll {
    width: 100%;
    max-width: 100%;
    overflow-x: auto;
    overscroll-behavior-inline: contain;
  }
  .table-scroll :deep(.el-table) { min-width: 1232px; }
  @media (max-width: 640px) { .lot-filter { width: 100%; } }
</style>
