<script setup>
/**
 * Админка: карточка КП — документы (открыть/скачать), ответы полей, чат, профиль участника.
 */
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { CircleCheck, CircleClose, Download, User, View } from '@element-plus/icons-vue';
import adminProposalsApi from '@/api/modules/adminProposals';
import { ROLES } from '@/constants/roles';
import { useAuthStore } from '@/stores/auth';
import { apiErrorMessage, formatDateTime } from '@/helpers/format';
import { isPreviewableFile, openBlobInNewTab, saveBlobAsFile } from '@/helpers/files';
import { DOCUMENT_ACCEPT, DOCUMENT_FORMATS_HINT } from '@/constants/documents';
import EtpIconButton from '@/components/ui/EtpIconButton.vue';
import ProposalChat from '@/components/ui/ProposalChat.vue';
import UserOrgDialog from '@/components/admin/UserOrgDialog.vue';
import proposalMessageNotificationsApi from '@/api/modules/proposalMessageNotifications';
import { useProposalMessageNotificationsStore } from '@/stores/proposalMessageNotifications';

const auth = useAuthStore();
const notifications = useProposalMessageNotificationsStore();
const route = useRoute();
const router = useRouter();

const procedureId = computed(() => route.params.id);
const proposalId = computed(() => route.params.proposalId);
const canMessage = computed(() => auth.hasRole([ROLES.SUPER_ADMIN, ROLES.TRADE_ADMIN]));
const canSendChatMessage = computed(() => canMessage.value && ['submitted', 'under_review', 'clarification'].includes(proposal.value?.status));
const chatReadOnlyHint = computed(() => {
    if (proposal.value?.status === 'admitted') {
        return 'КП допущено. Переписка сохранена для истории и доступна только для чтения.';
    }
    if (proposal.value?.status === 'rejected') {
        return 'КП отклонено. Переписка сохранена для истории и доступна только для чтения.';
    }
    return '';
});
const canDecideAdmission = computed(() => (
    auth.hasRole([ROLES.SUPER_ADMIN, ROLES.TRADE_ADMIN])
    && !proposal.value?.content_hidden
    && ['submitted', 'under_review'].includes(proposal.value?.status)
));
const canUploadDocuments = computed(() => (
    auth.hasRole([ROLES.SUPER_ADMIN, ROLES.TRADE_ADMIN])
    && !proposal.value?.content_hidden
    && ['draft', 'submitted', 'clarification'].includes(proposal.value?.status)
));

const loading = ref(false);
const proposal = ref(null);
const messages = ref([]);
const messageText = ref('');
const sending = ref(false);
const decidingAdmission = ref(false);
const uploading = ref(false);

const orgDialogVisible = ref(false);
/** @type {import('vue').Ref<number|string|null>} */
const orgDialogUserId = ref(null);

/** @type {ReturnType<typeof setInterval>|null} */
let pollTimer = null;

/**
 * @returns {Promise<void>}
 */
async function markMessagesRead() {
    await proposalMessageNotificationsApi.markAdminRead(procedureId.value, proposalId.value);
    notifications.refresh();
}

async function loadMessagesQuiet() {
    try {
        const m = await adminProposalsApi.listMessages(
            procedureId.value,
            proposalId.value,
            { skipGlobalLoader: true },
        );
        messages.value = Array.isArray(m.data.data) ? m.data.data : [];
    } catch {
        // ignore poll errors
    }
}

/**
 * @returns {Promise<void>}
 */
async function load() {
    loading.value = true;
    try {
        const [p, m] = await Promise.all([
            adminProposalsApi.show(procedureId.value, proposalId.value),
            adminProposalsApi.listMessages(procedureId.value, proposalId.value),
        ]);
        proposal.value = p.data.data ?? null;
        messages.value = Array.isArray(m.data.data) ? m.data.data : [];
        await markMessagesRead();
    } catch (e) {
        ElMessage.error(apiErrorMessage(e, 'Не удалось открыть КП'));
        proposal.value = null;
    } finally {
        loading.value = false;
    }
}

/**
 * @param {{ raw: File }} uploadFile Выбранный файл
 * @returns {Promise<void>}
 */
async function onUpload({ raw }) {
    if (!raw) {
        return;
    }

    uploading.value = true;
    try {
        await adminProposalsApi.uploadDocument(procedureId.value, proposalId.value, raw);
        ElMessage.success('Файл загружен');
        await load();
    } catch (e) {
        ElMessage.error(apiErrorMessage(e, 'Ошибка загрузки'));
    } finally {
        uploading.value = false;
    }
}

async function onOpenDoc(row) {
    try {
        const { data } = await adminProposalsApi.downloadDocument(
            procedureId.value,
            proposalId.value,
            row.id,
            { inline: true },
        );
        openBlobInNewTab(data);
    } catch (e) {
        ElMessage.error(apiErrorMessage(e, 'Не удалось открыть файл'));
    }
}

/**
 * @param {Record<string, unknown>} row Документ
 * @returns {Promise<void>}
 */
async function onDownloadDoc(row) {
    try {
        const { data } = await adminProposalsApi.downloadDocument(
            procedureId.value,
            proposalId.value,
            row.id,
        );
        saveBlobAsFile(data, String(row.file_name || 'document'));
    } catch (e) {
        ElMessage.error(apiErrorMessage(e, 'Не удалось скачать файл'));
    }
}

/**
 * @returns {void}
 */
function openParticipantCard() {
    const userId = proposal.value?.user_id;
    if (!userId) {
        ElMessage.warning('Нет ID участника');
        return;
    }
    orgDialogUserId.value = userId;
    orgDialogVisible.value = true;
}

/**
 * Допускает участника без дополнительного комментария.
 * @returns {Promise<void>}
 */
async function admitProposal() {
    decidingAdmission.value = true;
    try {
        const { data } = await adminProposalsApi.decideAdmission(procedureId.value, proposalId.value, {
            decision: 'admit',
        });
        ElMessage.success(data.message || 'Участник допущен');
        await load();
    } catch (e) {
        ElMessage.error(apiErrorMessage(e, 'Не удалось допустить участника'));
    } finally {
        decidingAdmission.value = false;
    }
}

/**
 * Запрашивает обязательную причину и отклоняет поздно поданное КП.
 *
 * @returns {Promise<void>}
 */
async function rejectProposal() {
    let reason;
    try {
        const result = await ElMessageBox.prompt(
            'Укажите причину отказа. Она будет показана участнику.',
            'Отклонение КП',
            {
                confirmButtonText: 'Отклонить',
                cancelButtonText: 'Отмена',
                confirmButtonClass: 'el-button--danger',
                inputType: 'textarea',
                inputPlaceholder: 'Причина отказа',
                inputValidator: (value) => (value?.trim() ? true : 'Укажите причину отказа.'),
            },
        );
        reason = result.value.trim();
    } catch {
        return;
    }

    decidingAdmission.value = true;
    try {
        const { data } = await adminProposalsApi.decideAdmission(procedureId.value, proposalId.value, {
            decision: 'reject',
            reason,
        });
        ElMessage.success(data.message || 'КП отклонено');
        await load();
    } catch (e) {
        ElMessage.error(apiErrorMessage(e, 'Не удалось отклонить КП'));
    } finally {
        decidingAdmission.value = false;
    }
}

/**
 * @returns {Promise<void>}
 */
async function onSend() {
    const text = messageText.value.trim();
    if (!text) {
        return;
    }
    sending.value = true;
    try {
        await adminProposalsApi.sendMessage(procedureId.value, proposalId.value, { message: text });
        messageText.value = '';
        ElMessage.success('Сообщение отправлено');
        await loadMessagesQuiet();
    } catch (e) {
        ElMessage.error(apiErrorMessage(e, 'Ошибка отправки'));
    } finally {
        sending.value = false;
    }
}

onMounted(() => {
    load();
    pollTimer = setInterval(loadMessagesQuiet, 5000);
});
onUnmounted(() => {
    if (pollTimer) {
        clearInterval(pollTimer);
    }
});
watch([procedureId, proposalId], load);
</script>

<template>
  <div class="etp-card" v-loading="loading">
    <el-button
      link
      type="primary"
      @click="router.push({ name: 'admin.proposals', params: { id: procedureId } })"
    >
      ← К списку КП
    </el-button>

    <template v-if="proposal">
      <h1>КП #{{ proposal.id }}</h1>
      <p class="muted">
        {{ proposal.participant_name }} · {{ proposal.status_label || proposal.status }}
        · {{ formatDateTime(proposal.submitted_at) }}
      </p>
      <el-button
        v-if="proposal.user_id"
        type="primary"
        link
        class="mb"
        @click="openParticipantCard"
      >
        <el-icon class="mr"><User /></el-icon>
        Профиль участника и документы организации
      </el-button>

      <section v-if="proposal.admission_decision" class="admission-decision mb">
        <h2>Решение о допуске</h2>
        <el-descriptions :column="1" border>
          <el-descriptions-item label="Решение">
            {{ proposal.admission_decision.decision_label || proposal.admission_decision.decision }}
          </el-descriptions-item>
          <el-descriptions-item v-if="proposal.admission_decision.reason" label="Комментарий">
            {{ proposal.admission_decision.reason }}
          </el-descriptions-item>
          <el-descriptions-item label="Принял решение">
            {{ proposal.admission_decision.decided_by_user?.email || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="Дата решения">
            {{ formatDateTime(proposal.admission_decision.decided_at) }}
          </el-descriptions-item>
        </el-descriptions>
      </section>

      <section v-else-if="canDecideAdmission" class="admission-actions mb">
        <h2>Решение о допуске</h2>
        <p class="muted">КП подано после окончания срока. Примите решение после проверки документов. После сохранения его нельзя изменить.</p>
        <div class="admission-actions__buttons">
          <el-button type="success" :loading="decidingAdmission" @click="admitProposal">
            <el-icon><CircleCheck /></el-icon>
            Допустить к участию
          </el-button>
          <el-button type="danger" plain :loading="decidingAdmission" @click="rejectProposal">
            <el-icon><CircleClose /></el-icon>
            Отклонить КП
          </el-button>
        </div>
      </section>

      <el-alert
        v-if="proposal.content_hidden"
        type="warning"
        :closable="false"
        show-icon
        class="mb"
        title="Полное содержимое КП временно недоступно."
      />

      <template v-else>
        <el-descriptions :column="1" border class="mb">
          <el-descriptions-item label="Участник">{{ proposal.participant_name }}</el-descriptions-item>
          <el-descriptions-item label="Согласие с формой договора">
            {{ formatDateTime(proposal.contract_form_agreed_at) }}
          </el-descriptions-item>
        </el-descriptions>

        <template v-if="proposal.field_values?.length">
          <h2>Ответы по полям анкеты</h2>
          <el-descriptions :column="1" border class="mb">
            <el-descriptions-item
              v-for="(fv, idx) in proposal.field_values"
              :key="fv.procedure_custom_field_id ?? idx"
              :label="fv.label || `Поле #${fv.procedure_custom_field_id}`"
            >
              {{ fv.value || '—' }}
            </el-descriptions-item>
          </el-descriptions>
        </template>

        <h2>Документы КП</h2>
        <p v-if="canUploadDocuments" class="muted hint">{{ DOCUMENT_FORMATS_HINT }}</p>
        <el-upload
          v-if="canUploadDocuments"
          :auto-upload="false"
          :show-file-list="false"
          :accept="DOCUMENT_ACCEPT"
          :disabled="uploading"
          class="mb"
          @change="onUpload"
        >
          <el-button :loading="uploading">Загрузить файл</el-button>
        </el-upload>
        <el-table :data="proposal.documents || []" size="small" empty-text="Нет файлов" class="mb">
          <el-table-column prop="file_name" label="Файл" min-width="220" />
          <el-table-column prop="type" label="Тип" width="120" />
          <el-table-column label="Действия" width="120" fixed="right">
            <template #default="{ row }">
              <div class="etp-table-actions">
                <EtpIconButton
                  v-if="isPreviewableFile(row.file_name)"
                  title="Открыть в новой вкладке"
                  @click="onOpenDoc(row)"
                >
                  <View />
                </EtpIconButton>
                <EtpIconButton title="Скачать" @click="onDownloadDoc(row)">
                  <Download />
                </EtpIconButton>
              </div>
            </template>
          </el-table-column>
        </el-table>
      </template>

       <h2>Переписка</h2>
        <ProposalChat :messages="messages" :current-user-id="auth.user?.id" />
        <el-alert v-if="chatReadOnlyHint" :title="chatReadOnlyHint" type="info" :closable="false" class="mt" />
        <template v-if="canSendChatMessage">
          <el-input v-model="messageText" type="textarea" :rows="3" class="mt" />
          <el-button type="primary" class="mt" :loading="sending" @click="onSend">Отправить</el-button>
        </template>
    </template>


    <UserOrgDialog v-model="orgDialogVisible" :user-id="orgDialogUserId" />
  </div>
</template>

<style scoped>
.muted {
  color: #6b7280;
}

h2 {
  font-size: 1.05rem;
}

.mb {
  margin: 1rem 0;
}

.mt {
  margin-top: 0.75rem;
}

.mr {
  margin-right: 0.35rem;
}

.admission-actions {
  border-left: 3px solid #409eff;
  padding: 0.25rem 0 0.25rem 1rem;
}

.admission-actions__buttons {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.dialog-hint {
  margin-top: 0;
  color: #4b5563;
}
</style>
