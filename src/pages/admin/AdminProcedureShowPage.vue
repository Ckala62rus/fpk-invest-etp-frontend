<script setup>
/**
 * Админка: карточка ТЗП — просмотр, правка базовых полей, публикация.
 */
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { Delete, Download, View } from '@element-plus/icons-vue';
import adminProceduresApi from '@/api/modules/adminProcedures';
import adminProcedureDocumentsApi from '@/api/modules/adminProcedureDocuments';
import adminProcedureExtrasApi from '@/api/modules/adminProcedureExtras';
import adminAuctionApi from '@/api/modules/adminAuction';
import AuctionWinners from '@/components/admin/auction/AuctionWinners.vue';
import AuctionBidsTable from '@/components/admin/auction/AuctionBidsTable.vue';
import AuctionPresence from '@/components/admin/auction/AuctionPresence.vue';
import AuctionProtocols from '@/components/admin/auction/AuctionProtocols.vue';
import { DOCUMENT_ACCEPT, DOCUMENT_FORMATS_HINT } from '@/constants/documents';
import { ROLES } from '@/constants/roles';
import { useAuthStore } from '@/stores/auth';
import { apiErrorMessage, formatDateTime, toNaiveDateTimeMoscow } from '@/helpers/format';
import { procedureStatusBadge } from '@/helpers/auctionTrade';
import { confirmAction } from '@/helpers/confirm';
import { isPreviewableFile, openBlobInNewTab, saveBlobAsFile } from '@/helpers/files';
import EtpIconButton from '@/components/ui/EtpIconButton.vue';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const id = computed(() => route.params.id);

const canWrite = computed(() => auth.hasRole([ROLES.SUPER_ADMIN, ROLES.TRADE_ADMIN]));
const canEditCore = computed(() => canWrite.value && procedure.value?.capabilities?.can_edit_core === true);
const canManageDocuments = computed(() => canWrite.value && procedure.value?.capabilities?.can_manage_documents === true);
const canManuallyClose = computed(() => canWrite.value && procedure.value?.capabilities?.can_manually_close === true);
const loading = ref(false);
const saving = ref(false);
const procedure = ref(null);
const auctionLots = ref([]);
/** Лоты и тикер — только для type=auction (не для запроса КП). */
const isAuction = computed(() => procedure.value?.type === 'auction');
const isRequestForProposal = computed(() => procedure.value?.type === 'request_for_proposal');
const canCreateAuction = computed(() => canWrite.value
    && !procedure.value?.manual_closed_at
    && isRequestForProposal.value
    && procedure.value?.status === 'completed');
const creatingAuction = ref(false);
const closing = ref(false);
const inviteVisible = ref(false);
const inviteEmailsText = ref('');
const inviteAttachments = ref([]);
const inviteSending = ref(false);

const procedureDocuments = ref(/** @type {Array<Record<string, unknown>>} */ ([]));
const docsLoading = ref(false);
const docUploading = ref(false);

const form = reactive({
    title: '',
    description: '',
    customer_contact_phone: '',
    starts_at: '',
    ends_at: '',
});

/**
 * @returns {Promise<void>}
 */
async function loadDocuments() {
    docsLoading.value = true;
    try {
        const { data } = await adminProcedureDocumentsApi.list(id.value);
        procedureDocuments.value = Array.isArray(data.data) ? data.data : [];
    } catch (e) {
        procedureDocuments.value = [];
        ElMessage.error(apiErrorMessage(e, 'Не удалось загрузить документы'));
    } finally {
        docsLoading.value = false;
    }
}

/**
 * Приводит ввод к маске российского номера: +7 (999) 123-45-67.
 * @param {string} value Введенное или вставленное значение
 * @returns {string}
 */
function formatCustomerContactPhone(value) {
    let digits = String(value ?? '').replace(/\D/g, '');

    if (digits.startsWith('8') || digits.startsWith('7')) {
        digits = digits.slice(1);
    }

    digits = digits.slice(0, 10);

    if (!digits) {
        return '';
    }

    let formatted = '+7';
    if (digits.length <= 3) {
        return `${formatted} (${digits}`;
    }

    formatted += ` (${digits.slice(0, 3)}) ${digits.slice(3, 6)}`;
    if (digits.length <= 6) {
        return formatted;
    }

    formatted += `-${digits.slice(6, 8)}`;
    if (digits.length <= 8) {
        return formatted;
    }

    return `${formatted}-${digits.slice(8, 10)}`;
}

/**
 * @param {string} value
 * @returns {void}
 */
function onCustomerContactPhoneInput(value) {
    form.customer_contact_phone = formatCustomerContactPhone(value);
}

/**
 * @returns {Promise<void>}
 */
async function load() {
    loading.value = true;
    try {
        const { data } = await adminProceduresApi.show(id.value);
        procedure.value = data.data ?? null;
        if (procedure.value) {
            form.title = procedure.value.title || '';
            form.description = procedure.value.description || '';
            form.customer_contact_phone = formatCustomerContactPhone(procedure.value.customer_contact_phone);
            form.starts_at = toNaiveDateTimeMoscow(procedure.value.starts_at);
            form.ends_at = toNaiveDateTimeMoscow(procedure.value.ends_at);
        }
        await loadDocuments();
        if (procedure.value?.type === 'auction') {
            try {
                const { data } = await adminAuctionApi.listLots(id.value);
                auctionLots.value = Array.isArray(data.data) ? data.data : [];
            } catch (e) {
                auctionLots.value = [];
                ElMessage.error(apiErrorMessage(e, 'Не удалось загрузить лоты аукциона'));
            }
        } else {
            auctionLots.value = [];
        }
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не найдено');
        procedure.value = null;
        procedureDocuments.value = [];
        auctionLots.value = [];
    } finally {
        loading.value = false;
    }
}

/**
 * @param {{ raw: File }} uploadFile Файл
 * @returns {Promise<void>}
 */
async function onUploadDocument({ raw }) {
    if (!raw || !canManageDocuments.value) {
        return;
    }
    docUploading.value = true;
    try {
        await adminProcedureDocumentsApi.upload(id.value, raw);
        ElMessage.success('Документ загружен');
        await loadDocuments();
    } catch (e) {
        ElMessage.error(apiErrorMessage(e, 'Не удалось загрузить документ'));
    } finally {
        docUploading.value = false;
    }
}

/**
 * @param {Record<string, unknown>} row Документ
 * @returns {Promise<void>}
 */
async function onOpenDocument(row) {
    try {
        const { data } = await adminProcedureDocumentsApi.download(id.value, row.id, { inline: true });
        openBlobInNewTab(data);
    } catch (e) {
        ElMessage.error(apiErrorMessage(e, 'Не удалось открыть файл'));
    }
}

/**
 * @param {Record<string, unknown>} row Документ
 * @returns {Promise<void>}
 */
async function onDownloadDocument(row) {
    try {
        const { data } = await adminProcedureDocumentsApi.download(id.value, row.id);
        saveBlobAsFile(data, String(row.file_name || 'document'));
    } catch (e) {
        ElMessage.error(apiErrorMessage(e, 'Не удалось скачать файл'));
    }
}

/**
 * @param {number|string} documentId ID документа
 * @returns {Promise<void>}
 */
async function onDeleteDocument(documentId) {
    if (!canManageDocuments.value) {
        return;
    }

    const ok = await confirmAction('Удалить этот файл документации?', 'Удаление');
    if (!ok) {
        return;
    }
    try {
        await adminProcedureDocumentsApi.destroy(id.value, documentId);
        ElMessage.success('Документ удалён');
        await loadDocuments();
    } catch (e) {
        ElMessage.error(apiErrorMessage(e, 'Не удалось удалить документ'));
    }
}

/**
 * @returns {Record<string, string|null>}
 */
function procedurePayload() {
    return {
        title: form.title,
        description: form.description,
        ...(isRequestForProposal.value
            ? { customer_contact_phone: form.customer_contact_phone || null }
            : {}),
        starts_at: form.starts_at || null,
        ends_at: form.ends_at || null,
    };
}

/**
 * @param {boolean} [withMessage=true] Показывать уведомление об обычном сохранении
 * @returns {Promise<boolean>} Сохранены ли данные
 */
async function saveProcedure(withMessage = true) {
    if (!canEditCore.value) {
        return false;
    }

    saving.value = true;
    try {
        await adminProceduresApi.update(id.value, procedurePayload());
        if (withMessage) {
            ElMessage.success('Сохранено');
        }
        return true;
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Ошибка сохранения');
        return false;
    } finally {
        saving.value = false;
    }
}

/**
 * @returns {Promise<void>}
 */
async function onSave() {
    if (await saveProcedure()) {
        await load();
    }
}

/**
 * Необратимо закрывает процедуру вручную.
 * @returns {Promise<void>}
 */
async function closeProcedure() {
    try {
        await ElMessageBox.confirm(
            'Сбор будет закрыт без возможности повторного открытия. После закрытия изменение данных и документации станет недоступно. Продолжить?',
            'Закрыть сбор',
            { confirmButtonText: 'Закрыть сбор', cancelButtonText: 'Отмена', type: 'warning' },
        );
        closing.value = true;
        const { data } = await adminProceduresApi.close(id.value);
        ElMessage.success(data.message || 'Процедура закрыта вручную');
        await load();
    } catch (e) {
        if (e !== 'cancel' && e !== 'close') {
            ElMessage.error(apiErrorMessage(e, 'Не удалось закрыть процедуру'));
        }
    } finally {
        closing.value = false;
    }
}

/**
 * Создаёт черновик аукциона на основании завершённого КП.
 * @returns {Promise<void>}
 */
async function createAuctionFromRfp() {
    try {
        await ElMessageBox.confirm(
            'Будет создан черновик аукциона с заказчиком, категорией и допущенными участниками. Остальные данные и настройки аукциона не переносятся. Продолжить?',
            'Создать аукцион по КП',
            { confirmButtonText: 'Создать аукцион', cancelButtonText: 'Отмена', type: 'warning' },
        );
        creatingAuction.value = true;
        const { data } = await adminProceduresApi.createAuction(id.value);
        const auction = data.data;
        ElMessage.success(data.message || 'Черновик аукциона создан');
        await router.push({ name: 'admin.procedures.show', params: { id: auction.id } });
    } catch (e) {
        if (e !== 'cancel' && e !== 'close') {
            ElMessage.error(apiErrorMessage(e, 'Не удалось создать аукцион'));
        }
    } finally {
        creatingAuction.value = false;
    }
}

/**
 * @returns {Promise<void>}
 */
async function onPublish() {
    try {
        await ElMessageBox.confirm(
            'Текущие изменения, включая даты, будут сохранены перед публикацией. Продолжить?',
            'Публикация',
        );
        if (!await saveProcedure(false)) {
            return;
        }
        await adminProceduresApi.publish(id.value);
        ElMessage.success('Опубликовано');
        await load();
    } catch (e) {
        if (e !== 'cancel') {
            ElMessage.error(e?.response?.data?.message || 'Ошибка публикации');
        }
    }
}

/**
 * @returns {void}
 */
function openInvites() {
    inviteEmailsText.value = '';
    inviteAttachments.value = [];
    inviteVisible.value = true;
}

/**
 * Отсекает неподходящие и слишком большие файлы до отправки формы.
 * @param {{ raw: File }} uploadFile Выбранный файл
 * @returns {boolean}
 */
function validateInviteAttachment(uploadFile) {
    const allowedExtensions = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'zip'];
    const extension = uploadFile.raw.name.split('.').pop()?.toLowerCase();

    if (!extension || !allowedExtensions.includes(extension)) {
        ElMessage.error('Можно приложить PDF, Word, Excel или ZIP');
        return false;
    }

    if (uploadFile.raw.size > 5 * 1024 * 1024) {
        ElMessage.error('Размер одного вложения не должен превышать 5 МБ');
        return false;
    }

    return true;
}

/**
 * Массовая рассылка внешних приглашений по email.
 * @returns {Promise<void>}
 */
async function sendInvites() {
    const emails = inviteEmailsText.value
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

    if (!emails.length) {
        ElMessage.warning('Укажите хотя бы один email');
        return;
    }

    if (inviteAttachments.value.length > 5) {
        ElMessage.warning('К приглашению можно приложить не более 5 файлов');
        return;
    }

    const totalAttachmentSize = inviteAttachments.value.reduce(
        (total, attachment) => total + (attachment.raw?.size || 0),
        0,
    );
    if (totalAttachmentSize > 15 * 1024 * 1024) {
        ElMessage.warning('Общий размер вложений не должен превышать 15 МБ');
        return;
    }

    const payload = new FormData();
    emails.forEach((email) => payload.append('emails[]', email));
    inviteAttachments.value.forEach((attachment) => {
        if (attachment.raw instanceof File) {
            payload.append('attachments[]', attachment.raw);
        }
    });

    inviteSending.value = true;
    try {
        const { data } = await adminProcedureExtrasApi.sendExternalInvites(id.value, payload);
        ElMessage.success(data.message || `Приглашения поставлены в очередь (${emails.length})`);
        inviteVisible.value = false;
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Ошибка рассылки');
    } finally {
        inviteSending.value = false;
    }
}

onMounted(load);
watch(id, load);
</script>

<template>
  <div v-loading="loading">
    <el-button link type="primary" @click="router.push({ name: 'admin.procedures' })">
      ← К списку
    </el-button>

    <template v-if="procedure">
      <header class="procedure-header">
        <div class="procedure-header__main">
          <p class="procedure-header__eyebrow">
            {{ procedure.type_label || procedure.type }} · № {{ procedure.number }}
          </p>
          <h1>{{ procedure.title }}</h1>
          <p class="procedure-header__company">
            Заказчик: <strong>{{ procedure.company?.name || 'Не указан' }}</strong>
          </p>
        </div>
        <div class="procedure-header__meta">
          <el-tag :type="procedureStatusBadge(procedure).tagType" effect="light" round>
            {{ procedureStatusBadge(procedure).label }}
          </el-tag>
          <span v-if="procedure.ends_at">Окончание: {{ formatDateTime(procedure.ends_at) }}</span>
          <span v-if="isAuction && procedure.auction_is_paused" class="procedure-header__paused">
            Ставки временно не принимаются
          </span>
        </div>
      </header>

      <el-space wrap class="mb">
        <el-button
          v-if="canEditCore && procedure.status === 'draft'"
          type="success"
          @click="onPublish"
        >
          Сохранить и опубликовать
        </el-button>
        <el-button
          v-if="canCreateAuction"
          type="warning"
          :loading="creatingAuction"
          @click="createAuctionFromRfp"
        >
          Создать аукцион по КП
        </el-button>
        <el-button
          v-if="canManuallyClose"
          type="danger"
          :loading="closing"
          @click="closeProcedure"
        >
          Закрыть сбор
        </el-button>
        <el-button v-if="canManageDocuments" @click="openInvites">
          Внешние приглашения
        </el-button>
        <el-button
          v-if="isAuction"
          type="warning"
          @click="router.push({ name: 'admin.auction', params: { id: procedure.id } })"
        >
          Управление жизненным циклом и настройками
        </el-button>
      </el-space>

        <el-alert
          v-if="isAuction && procedure.source_procedure"
          class="mb"
          type="info"
          :closable="false"
          show-icon
        >
          <template #title>
            Создан по завершённому КП:
            <el-link
              type="primary"
              @click="router.push({ name: 'admin.procedures.show', params: { id: procedure.source_procedure.id } })"
            >
              № {{ procedure.source_procedure.number }}
            </el-link>
            <span v-if="procedure.source_procedure.title"> — {{ procedure.source_procedure.title }}</span>
          </template>
        </el-alert>

        <el-alert
          v-if="isRequestForProposal && procedure.created_auctions?.length"
          class="mb"
          type="info"
          :closable="false"
          show-icon
        >
          <template #title>
            Созданные по этому КП аукционы:
            <template v-for="(auction, index) in procedure.created_auctions" :key="auction.id">
              <span v-if="index">, </span>
              <el-link
                type="primary"
                @click="router.push({ name: 'admin.procedures.show', params: { id: auction.id } })"
              >
                № {{ auction.number }}
              </el-link>
              <span v-if="auction.status_label"> ({{ auction.status_label }})</span>
            </template>
          </template>
        </el-alert>

        <el-alert
          class="mb"
          type="info"
        :closable="false"
        show-icon
        title="Настраиваемые поля — анкета участника при подаче КП (ответы видны в карточке КП). Доп. условия — параметры самой процедуры (сроки поставки и т.п.), их задаёт администратор, участник их не заполняет."
      />

      <el-alert
        v-if="procedure.manual_closed_at"
        class="mb"
        type="warning"
        :closable="false"
        show-icon
        title="Процедура закрыта вручную. Редактирование основных данных и документации недоступно."
      />

      <el-form v-if="canEditCore" label-position="top" @submit.prevent="onSave">
        <el-form-item label="Название">
          <el-input v-model="form.title" />
        </el-form-item>
        <el-form-item label="Описание">
          <el-input v-model="form.description" type="textarea" :rows="4" />
        </el-form-item>
        <el-form-item v-if="isRequestForProposal" label="Телефон заказчика">
          <el-input
            :model-value="form.customer_contact_phone"
            type="tel"
            inputmode="tel"
            autocomplete="tel"
            maxlength="18"
            placeholder="+7 (___) ___-__-__"
            @update:model-value="onCustomerContactPhoneInput"
          />
        </el-form-item>
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item label="Начало">
              <el-date-picker
                v-model="form.starts_at"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="Окончание">
              <el-date-picker
                v-model="form.ends_at"
                type="datetime"
                value-format="YYYY-MM-DD HH:mm:ss"
                style="width: 100%"
              />
            </el-form-item>
          </el-col>
        </el-row>
        <el-button type="primary" native-type="submit" :loading="saving">Сохранить</el-button>
      </el-form>

      <el-descriptions v-else :column="1" border class="mt">
        <el-descriptions-item label="Описание">{{ procedure.description || '—' }}</el-descriptions-item>
        <el-descriptions-item label="Заказчик">{{ procedure.company?.name || procedure.company_id }}</el-descriptions-item>
        <el-descriptions-item label="Категория">{{ procedure.classifier_category?.name || procedure.classifier_category_id }}</el-descriptions-item>
      </el-descriptions>

      <h2 class="section-title">Конкурсная документация</h2>
      <p class="muted">{{ DOCUMENT_FORMATS_HINT }}</p>
      <el-upload
        v-if="canManageDocuments"
        :auto-upload="false"
        :show-file-list="false"
        :accept="DOCUMENT_ACCEPT"
        :disabled="docUploading"
        @change="onUploadDocument"
      >
        <el-button :loading="docUploading">Загрузить файл</el-button>
      </el-upload>
      <el-table
        v-loading="docsLoading"
        :data="procedureDocuments"
        size="small"
        empty-text="Документов пока нет"
        class="mt"
      >
        <el-table-column prop="file_name" label="Файл" min-width="220" />
        <el-table-column label="Загружен" width="160">
          <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="Действия" width="150" fixed="right">
          <template #default="{ row }">
            <div class="etp-table-actions">
              <EtpIconButton
                v-if="isPreviewableFile(row.file_name)"
                title="Открыть в новой вкладке"
                @click="onOpenDocument(row)"
              >
                <View />
              </EtpIconButton>
              <EtpIconButton title="Скачать" @click="onDownloadDocument(row)">
                <Download />
              </EtpIconButton>
              <EtpIconButton
                v-if="canManageDocuments"
                type="danger"
                title="Удалить"
                @click="onDeleteDocument(row.id)"
              >
                <Delete />
              </EtpIconButton>
            </div>
          </template>
        </el-table-column>
      </el-table>

      <el-alert
        class="mt"
        type="info"
        :closable="false"
        show-icon
        title="КП — для запроса предложений. Лоты и аукцион — только если тип ТЗП «Электронный аукцион»."
      />

      <section v-if="isAuction" class="auction-overview">
        <div class="auction-overview-head">
          <div>
            <p class="auction-kicker">Оперативная сводка</p>
            <h2>Ход аукциона</h2>
            <p>Победители, ставки, присутствие участников и документы торгов.</p>
          </div>
          <el-button type="primary" plain @click="router.push({ name: 'admin.auction', params: { id: procedure.id } })">
            Настройки и жизненный цикл
          </el-button>
        </div>
        <AuctionWinners :lots="auctionLots.filter((lot) => lot.winner_user_id || lot.winner)" />
        <AuctionPresence :procedure-id="procedure.id" />
        <AuctionProtocols :procedure-id="procedure.id" />
        <AuctionBidsTable :procedure-id="procedure.id" :lots="auctionLots" :can-write="canWrite" />
      </section>

      <el-dialog v-model="inviteVisible" title="Внешние приглашения" width="520px">
        <p class="muted">
          Email через запятую, точку с запятой или с новой строки (до 500 адресов).
        </p>
        <el-input
          v-model="inviteEmailsText"
          type="textarea"
          :rows="6"
          placeholder="user@example.com"
        />
        <el-form-item class="mt" label="Файлы в письме (до 5 файлов по 5 МБ)">
          <el-upload
            v-model:file-list="inviteAttachments"
            :auto-upload="false"
            :before-upload="validateInviteAttachment"
            :limit="5"
            multiple
            accept=".pdf,.doc,.docx,.xls,.xlsx,.zip"
          >
            <el-button>Выбрать файлы</el-button>
            <template #tip>
              <div class="el-upload__tip">
                PDF, Word, Excel или ZIP. Общий размер — не более 15 МБ.
              </div>
            </template>
          </el-upload>
        </el-form-item>
        <template #footer>
          <el-button @click="inviteVisible = false">Отмена</el-button>
          <el-button type="primary" :loading="inviteSending" @click="sendInvites">
            Отправить
          </el-button>
        </template>
      </el-dialog>
    </template>
  </div>
</template>

<style scoped>
.muted {
  color: #6b7280;
}

.procedure-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 1rem 1.5rem;
  margin: 0.5rem 0 1.25rem;
  padding: 0 0 1.25rem;
  border-bottom: 1px solid #e9edf3;
}

.procedure-header__main {
  min-width: 0;
}

.procedure-header__eyebrow {
  margin: 0 0 0.35rem;
  color: #64748b;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.procedure-header h1 {
  max-width: 760px;
  margin: 0;
  color: #0f172a;
  font-size: clamp(1.7rem, 3vw, 2.25rem);
  font-weight: 750;
  letter-spacing: -0.035em;
  line-height: 1.15;
  text-wrap: balance;
}

.procedure-header__company {
  margin: 0.45rem 0 0;
  color: #64748b;
  font-size: 0.9rem;
}

.procedure-header__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.5rem 0.75rem;
  color: #64748b;
  font-size: 0.875rem;
}

.procedure-header__paused {
  color: #b54708;
  font-weight: 600;
}

@media (max-width: 640px) {
  .procedure-header {
    align-items: flex-start;
    margin-bottom: 1rem;
  }

  .procedure-header__meta {
    justify-content: flex-start;
  }
}

.mb,
.mt {
  margin: 1rem 0;
}

/* Обёртка нужна, чтобы tooltip работал на disabled-кнопке */
.btn-disabled-wrap {
  display: inline-block;
}

.section-title {
  font-size: 1.05rem;
  margin: 1.25rem 0 0.5rem;
}

.auction-overview {
  display: grid;
  min-width: 0;
  gap: 1rem;
  margin: 1.5rem 0;
  padding: 1.25rem;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 14px;
}

.auction-overview-head {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  justify-content: space-between;
  gap: 1rem;
}

.auction-overview-head h2 {
  margin: 0.15rem 0;
  font-size: 1.2rem;
  color: #0f172a;
}

.auction-overview-head p:not(.auction-kicker) {
  margin: 0;
  color: #64748b;
  font-size: 0.9rem;
}

.auction-kicker,
:global(.eyebrow) {
  margin: 0;
  color: #2563eb;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

:global(.auction-detail-section) {
  min-width: 0;
  max-width: 100%;
  padding: 1.15rem;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
}

:global(.section-heading) {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1rem;
}

:global(.section-heading h2) {
  margin: 0.2rem 0;
  color: #1e293b;
  font-size: 1.05rem;
}

:global(.section-note) {
  margin: 0;
  color: #64748b;
  font-size: 0.82rem;
  line-height: 1.45;
}

:global(.details-table) {
  width: 100%;
}

@media (max-width: 640px) {
  .auction-overview { padding: 0.85rem; }
  :global(.auction-detail-section) { padding: 0.9rem; }
}
</style>
