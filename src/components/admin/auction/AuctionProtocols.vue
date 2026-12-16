<script setup>
import { ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import adminAuctionApi from '@/api/modules/adminAuction';
import { formatDateTime } from '@/helpers/format';
import { openBlobInNewTab, saveBlobAsFile } from '@/helpers/files';

const props = defineProps({ procedureId: { type: [Number, String], required: true } });
const protocols = ref([]);
const loading = ref(false);

async function load() {
    if (!props.procedureId) return;
    loading.value = true;
    try {
        const { data } = await adminAuctionApi.listProtocols(props.procedureId);
        protocols.value = Array.isArray(data.data) ? data.data : [];
    } catch (e) {
        protocols.value = [];
        ElMessage.error(e?.response?.data?.message || 'Не удалось загрузить протоколы');
    } finally { loading.value = false; }
}

async function withProtocol(row, action, fallback) {
    try {
        const { data } = await adminAuctionApi.downloadProtocol(props.procedureId, row.id);
        if (data instanceof Blob && data.type?.includes('json')) {
            throw new Error(JSON.parse(await data.text()).message || fallback);
        }
        action(data);
    } catch (e) {
        let message = e?.message || e?.response?.data?.message || fallback;
        if (e?.response?.data instanceof Blob) {
            try { message = JSON.parse(await e.response.data.text())?.message || message; } catch { /* ignore */ }
        }
        ElMessage.error(message);
    }
}

watch(() => props.procedureId, load, { immediate: true });
</script>

<template>
  <section class="auction-detail-section">
    <div class="section-heading">
      <div>
        <p class="eyebrow">Документы торгов</p>
        <h2>Протоколы</h2>
        <p class="section-note">PDF создаётся при завершении аукциона или из раздела управления.</p>
      </div>
      <el-button text type="primary" @click="load">Обновить</el-button>
    </div>
    <div class="table-scroll">
      <el-table v-loading="loading" :data="protocols" size="small" empty-text="Нет сформированных протоколов" class="details-table">
        <el-table-column prop="id" label="ID" width="72" />
        <el-table-column label="Сформирован" width="180"><template #default="{ row }">{{ formatDateTime(row.generated_at) }}</template></el-table-column>
        <el-table-column label="Кем" min-width="150"><template #default="{ row }">{{ row.generated_by ? `user #${row.generated_by}` : 'авто' }}</template></el-table-column>
        <el-table-column label="Файл" width="180" fixed="right"><template #default="{ row }"><el-button link type="primary" @click="withProtocol(row, openBlobInNewTab, 'Не удалось открыть протокол')">Открыть</el-button><el-button link type="primary" @click="withProtocol(row, (data) => saveBlobAsFile(data, `protocol-${procedureId}-${row.id}.pdf`), 'Не удалось скачать протокол')">Скачать</el-button></template></el-table-column>
      </el-table>
    </div>
  </section>
</template>

<style scoped>
.table-scroll {
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
  overscroll-behavior-inline: contain;
}
.table-scroll :deep(.el-table) { min-width: 580px; }
</style>
