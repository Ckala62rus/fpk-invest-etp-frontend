<script setup>
import { onMounted, onUnmounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { Bell, Close } from '@element-plus/icons-vue';
import { ElMessage } from 'element-plus';
import { useProposalMessageNotificationsStore } from '@/stores/proposalMessageNotifications';
import { formatDateTime } from '@/helpers/format';

const props = defineProps({ area: { type: String, required: true } });
const router = useRouter();
const notifications = useProposalMessageNotificationsStore();
const visible = ref(false);
const busyId = ref(null);
const clearing = ref(false);

async function openChat(item) {
    visible.value = false;
    if (props.area === 'admin') {
        await router.push({ name: 'admin.proposals.show', params: { id: item.procedure_id, proposalId: item.proposal_id } });
    } else {
        await router.push({ name: 'cabinet.proposals.show', params: { id: item.proposal_id } });
    }
}

async function dismiss(item) {
    busyId.value = item.id;
    try {
        await notifications.dismiss(item.id);
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось удалить уведомление');
    } finally {
        busyId.value = null;
    }
}

async function dismissAll() {
    clearing.value = true;
    try {
        await notifications.dismissAll();
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось удалить уведомления');
    } finally {
        clearing.value = false;
    }
}

onMounted(() => notifications.startPolling());
onUnmounted(() => notifications.stopPolling());
</script>

<template>
  <el-popover v-model:visible="visible" placement="bottom-end" :width="400" trigger="click" @show="notifications.refresh">
    <template #reference>
      <el-badge :value="notifications.unreadCount" :hidden="!notifications.unreadCount" :max="99" class="notification-badge">
        <el-button circle aria-label="Непрочитанные сообщения" title="Непрочитанные сообщения">
          <el-icon><Bell /></el-icon>
        </el-button>
      </el-badge>
    </template>
    <div class="notification-head">
      <strong>Новые сообщения</strong>
      <el-button v-if="notifications.items.length" link type="primary" :loading="clearing" @click="dismissAll">Очистить все</el-button>
    </div>
    <div v-if="notifications.items.length" class="notification-list">
      <div v-for="item in notifications.items" :key="item.id" class="notification-row">
        <button type="button" class="notification-item" title="Открыть переписку" @click="openChat(item)">
          <strong>{{ item.sender_name }}</strong>
          <span>{{ item.message_preview }}</span>
          <small>{{ formatDateTime(item.created_at) }}</small>
        </button>
        <el-button
          circle
          text
          type="info"
          :loading="busyId === item.id"
          title="Удалить уведомление"
          aria-label="Удалить уведомление"
          @click="dismiss(item)"
        >
          <el-icon><Close /></el-icon>
        </el-button>
      </div>
    </div>
    <p v-else class="notification-empty">Непрочитанных сообщений нет.</p>
  </el-popover>
</template>

<style scoped>
.notification-badge { display: inline-flex; }
.notification-head { display: flex; align-items: center; justify-content: space-between; padding: 0.25rem 0 0.75rem; border-bottom: 1px solid #eff2f5; }
.notification-list { max-height: 360px; overflow-y: auto; }
.notification-row { display: flex; align-items: center; gap: 0.25rem; border-bottom: 1px solid #eff2f5; }
.notification-item { display: flex; flex: 1; min-width: 0; padding: 0.8rem 0.2rem; text-align: left; flex-direction: column; gap: 0.2rem; border: 0; background: transparent; cursor: pointer; }
.notification-item:hover strong { color: #009ef7; }
.notification-item span { overflow: hidden; color: #5e6278; font-size: 0.875rem; text-overflow: ellipsis; white-space: nowrap; }
.notification-item small { color: #a1a5b7; }
.notification-empty { margin: 1rem 0 0.25rem; color: #7e8299; }
</style>
