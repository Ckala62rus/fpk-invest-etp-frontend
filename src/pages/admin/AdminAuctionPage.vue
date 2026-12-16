<script setup>
/**
 * Админка аукциона: настройки и управление жизненным циклом торгов.
 */
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import adminAuctionApi from '@/api/modules/adminAuction';
import adminProceduresApi from '@/api/modules/adminProcedures';
import { ROLES } from '@/constants/roles';
import { useAuthStore } from '@/stores/auth';
import { auctionTradeBadge } from '@/helpers/auctionTrade';
import { formatDateTime } from '@/helpers/format';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const procedureId = computed(() => route.params.id);
const canWrite = computed(() => auth.hasRole([ROLES.SUPER_ADMIN, ROLES.TRADE_ADMIN]));

/** Режим проверки шага ставки (bid_mode). */
const BID_MODES = [
    {
        value: 'standard',
        label: 'Стандартный',
        hint: 'Ставка должна быть лучше текущей цены (выше или ниже — по направлению аукциона). Шаг лота не проверяется строго.',
    },
    {
        value: 'step_minimum',
        label: 'Не меньше шага лота',
        hint: 'Разница с текущей ценой должна быть не меньше «Шага ставки» у лота. Рекомендуется для большинства торгов.',
    },
];

/** Направление торгов (auction_mode). */
const AUCTION_MODES = [
    {
        value: 'decrease',
        label: 'На понижение',
        hint: 'Типичная закупка: кто предложит меньшую цену. Новая ставка должна быть ниже текущей.',
    },
    {
        value: 'increase',
        label: 'На повышение',
        hint: 'Кто даст больше (продажа / торги вверх). Новая ставка должна быть выше текущей.',
    },
];

/** Как выбрать победителя при финише (winner_mode). */
const WINNER_MODES = [
    {
        value: 'per_lot',
        label: 'Победитель по каждому лоту',
        hint: 'У каждого лота свой победитель — лучшая неотменённая ставка по этому лоту.',
    },
    {
        value: 'total_sum',
        label: 'Победитель по сумме лотов',
        hint: 'Ищет участника с лучшей суммой по всем лотам (нужны ставки по каждому лоту); иначе запасной расчёт как «по лотам».',
    },
];

const loading = ref(false);
/** Карточка ТЗП: status + фаза торгов (пауза отдельно от in_progress). */
const procedure = ref(null);
const isPaused = ref(false);
const settings = reactive({
    bid_mode: 'step_minimum',
    auction_mode: 'decrease',
    extension_minutes: 5,
    extension_trigger_minutes: 5,
    idle_timeout_minutes: 30,
    forbid_equal_bids: true,
    winner_mode: 'per_lot',
    only_admitted_from_rfp: false,
});
const tradeBadge = computed(() =>
    auctionTradeBadge(procedure.value?.auction_trade_status),
);

/** Фаза торгов с учётом is_paused из настроек (если карточка ещё не подгрузилась). */
const tradePhase = computed(() => {
    const fromProc = procedure.value?.auction_trade_status;
    if (fromProc) {
        return fromProc;
    }
    if (isPaused.value) {
        return 'paused';
    }
    return '';
});

/** Старт: только из «ожидает аукциона» (бэкенд не примет из черновика). */
const showStart = computed(
    () => tradePhase.value === 'pending' && procedure.value?.status === 'auction_pending',
);
/** Пауза: торги идут. */
const showPause = computed(() => tradePhase.value === 'running');
/** Продолжить: только на паузе. */
const showResume = computed(() => tradePhase.value === 'paused');
/** Финиш: пока торги активны (идут или на паузе). */
const showFinish = computed(
    () => tradePhase.value === 'running' || tradePhase.value === 'paused',
);
/** PDF: после старта (в т.ч. после финиша — перегенерация). */
const showProtocol = computed(
    () => ['running', 'paused', 'finished'].includes(tradePhase.value),
);

/**
 * @param {Array<{ value: string, label: string }>} options Список
 * @param {string} value Текущее значение
 * @returns {string}
 */
function optionLabel(options, value) {
    return options.find((o) => o.value === value)?.label || value || '—';
}

/**
 * @returns {Promise<void>}
 */
async function load() {
    loading.value = true;
    try {
        const [s, proc] = await Promise.all([
            adminAuctionApi.getSettings(procedureId.value),
            adminProceduresApi.show(procedureId.value).catch(() => null),
        ]);
        const st = s.data.data ?? {};
        Object.assign(settings, {
            bid_mode: st.bid_mode || 'step_minimum',
            auction_mode: st.auction_mode || 'decrease',
            extension_minutes: st.extension_minutes ?? 5,
            extension_trigger_minutes: st.extension_trigger_minutes ?? 5,
            idle_timeout_minutes: st.idle_timeout_minutes ?? 30,
            forbid_equal_bids: Boolean(st.forbid_equal_bids),
            winner_mode: st.winner_mode || 'per_lot',
            only_admitted_from_rfp: Boolean(st.only_admitted_from_rfp),
        });
        isPaused.value = Boolean(st.is_paused);
        procedure.value = proc?.data?.data ?? null;
        if (procedure.value && procedure.value.auction_is_paused != null) {
            isPaused.value = Boolean(procedure.value.auction_is_paused);
        }
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось загрузить аукцион');
    } finally {
        loading.value = false;
    }
}

/**
 * @returns {Promise<void>}
 */
async function saveSettings() {
    try {
        await adminAuctionApi.updateSettings(procedureId.value, { ...settings });
        ElMessage.success('Настройки сохранены');
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Ошибка сохранения');
    }
}

/**
 * @param {'start'|'pause'|'resume'|'finish'} action Действие
 * @returns {Promise<void>}
 */
async function onLifecycle(action) {
    const winnerLabel = optionLabel(WINNER_MODES, settings.winner_mode);
    const labels = {
        start: 'Запустить торги? Участники смогут подавать ставки.',
        pause: 'Поставить на паузу? Новые ставки временно нельзя.',
        resume: 'Снять паузу и продолжить торги?',
        finish: `Завершить торги и назначить победителей по правилу «${winnerLabel}»?`,
    };
    await ElMessageBox.confirm(labels[action], 'Аукцион');
    try {
        await adminAuctionApi.lifecycle(procedureId.value, action);
        ElMessage.success('Готово');
        await load();
    } catch (e) {
        if (e !== 'cancel') {
            ElMessage.error(e?.response?.data?.message || 'Ошибка');
        }
    }
}

/**
 * @returns {Promise<void>}
 */
async function onProtocol() {
    try {
        await adminAuctionApi.generateProtocol(procedureId.value);
        ElMessage.success('Протокол поставлен в очередь');
        await load();
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Ошибка');
    }
}

onMounted(load);
watch(procedureId, load);
</script>

<template>
  <div class="etp-card" v-loading="loading">
    <el-button link type="primary" @click="router.push({ name: 'admin.procedures.show', params: { id: procedureId } })">
      ← К процедуре
    </el-button>
    <h1>Управление аукционом #{{ procedureId }}</h1>
    <div class="status-row mb">
      <el-tag :type="tradeBadge.tagType" size="large" effect="dark">
        {{ procedure?.auction_trade_status_label || tradeBadge.label }}
      </el-tag>
      <span v-if="procedure" class="status-meta">
        Статус ТЗП: {{ procedure.status_label || procedure.status }}
        <template v-if="isPaused && procedure.auction_setting?.paused_at">
          · пауза с {{ formatDateTime(procedure.auction_setting.paused_at) }}
        </template>
      </span>
    </div>
    <el-alert
      v-if="isPaused"
      type="warning"
      :closable="false"
      show-icon
      class="mb"
      title="Торги на паузе — участники не могут подавать ставки, пока не нажмёте «Продолжить»."
    />
    <p class="intro">
      <template v-if="showStart">
        Сохраните настройки и лоты, затем нажмите <strong>Старт</strong> — участники смогут ставить.
      </template>
      <template v-else-if="showPause">
        Торги идут. Можно поставить <strong>Паузу</strong> или завершить кнопкой <strong>Финиш</strong>.
      </template>
      <template v-else-if="showResume">
        Торги на паузе. Нажмите <strong>Продолжить</strong> или завершите кнопкой <strong>Финиш</strong>.
      </template>
      <template v-else-if="tradePhase === 'finished'">
        Торги завершены. При необходимости перегенерируйте PDF-протокол.
      </template>
      <template v-else>
        Сначала сохраните настройки и убедитесь, что есть лоты. Затем опубликуйте процедуру
        (статус «ожидает аукциона») и нажмите <strong>Старт</strong>.
      </template>
    </p>

    <div v-if="canWrite" class="actions mb">
      <el-button v-if="showStart" type="success" @click="onLifecycle('start')">Старт</el-button>
      <el-button v-if="showPause" @click="onLifecycle('pause')">Пауза</el-button>
      <el-button v-if="showResume" type="warning" @click="onLifecycle('resume')">Продолжить</el-button>
      <el-button v-if="showFinish" type="danger" @click="onLifecycle('finish')">Финиш</el-button>
      <el-button v-if="showProtocol" @click="onProtocol">Сгенерировать PDF-протокол</el-button>
      <span
        v-if="!showStart && !showPause && !showResume && !showFinish && !showProtocol"
        class="status-meta"
      >
        Нет доступных действий для текущего статуса.
      </span>
    </div>

    <h2>Настройки торгов</h2>
    <el-form v-if="canWrite" label-position="top" class="mb settings-form" @submit.prevent="saveSettings">
      <el-row :gutter="16">
        <el-col :md="12" :sm="24">
          <el-form-item label="Направление аукциона">
            <el-select v-model="settings.auction_mode" style="width: 100%">
              <el-option
                v-for="opt in AUCTION_MODES"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>
            <div class="field-hint">
              {{ AUCTION_MODES.find((o) => o.value === settings.auction_mode)?.hint }}
            </div>
          </el-form-item>
        </el-col>
        <el-col :md="12" :sm="24">
          <el-form-item label="Правило шага ставки">
            <el-select v-model="settings.bid_mode" style="width: 100%">
              <el-option
                v-for="opt in BID_MODES"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>
            <div class="field-hint">
              {{ BID_MODES.find((o) => o.value === settings.bid_mode)?.hint }}
            </div>
          </el-form-item>
        </el-col>
        <el-col :md="12" :sm="24">
          <el-form-item label="Как определить победителя">
            <el-select v-model="settings.winner_mode" style="width: 100%">
              <el-option
                v-for="opt in WINNER_MODES"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </el-select>
            <div class="field-hint">
              {{ WINNER_MODES.find((o) => o.value === settings.winner_mode)?.hint }}
            </div>
          </el-form-item>
        </el-col>
        <el-col :md="12" :sm="24">
          <el-form-item label="Запретить равные ставки">
            <el-switch v-model="settings.forbid_equal_bids" />
            <div class="field-hint">
              Если включено — нельзя поставить ту же сумму, что уже есть у другого участника
              (нужно улучшить цену).
            </div>
          </el-form-item>
        </el-col>
        <el-col :md="8" :sm="12">
          <el-form-item label="Продление, минут">
            <el-input-number v-model="settings.extension_minutes" :min="1" style="width: 100%" />
            <div class="field-hint">
              На сколько минут сдвигается окончание торгов, если ставка пришла в «зоне продления».
            </div>
          </el-form-item>
        </el-col>
        <el-col :md="8" :sm="12">
          <el-form-item label="Зона продления, минут до конца">
            <el-input-number v-model="settings.extension_trigger_minutes" :min="1" style="width: 100%" />
            <div class="field-hint">
              За сколько минут до конца ставка уже запускает автопродление.
              Пример: 5 — ставка в последние 5 минут продлевает торги.
            </div>
          </el-form-item>
        </el-col>
        <el-col :md="8" :sm="12">
          <el-form-item label="Таймаут бездействия, минут">
            <el-input-number v-model="settings.idle_timeout_minutes" :min="0" :max="1440" style="width: 100%" />
            <div class="field-hint">
              Сколько минут без ставок до автозавершения торгов.
              <strong>0 — выкл</strong> (не закрывать из‑за простоя; останутся только срок окончания
              и кнопка «Финиш»). По умолчанию 30. Меняется до старта торгов.
            </div>
          </el-form-item>
        </el-col>
        <el-col :md="12" :sm="24">
          <el-form-item label="Только допущенные с этапа КП">
            <el-switch v-model="settings.only_admitted_from_rfp" />
            <div class="field-hint">
              Включайте, если к аукциону пускают только участников, которых допустили
              по связанному запросу коммерческих предложений. Для обычного аукциона оставьте выкл.
            </div>
          </el-form-item>
        </el-col>
      </el-row>
      <el-button type="primary" native-type="submit">Сохранить настройки</el-button>
    </el-form>

    <el-descriptions v-else :column="1" border class="mb">
      <el-descriptions-item label="Направление">
        {{ optionLabel(AUCTION_MODES, settings.auction_mode) }}
      </el-descriptions-item>
      <el-descriptions-item label="Правило шага">
        {{ optionLabel(BID_MODES, settings.bid_mode) }}
      </el-descriptions-item>
      <el-descriptions-item label="Победитель">
        {{ optionLabel(WINNER_MODES, settings.winner_mode) }}
      </el-descriptions-item>
    </el-descriptions>

    <el-alert
      class="details-moved-note"
      type="info"
      :closable="false"
      show-icon
      title="Победители, ставки, присутствие участников и протоколы находятся в карточке процедуры."
    >
      <template #default>
        <el-button link type="primary" @click="router.push({ name: 'admin.procedures.show', params: { id: procedureId } })">
          Перейти к карточке аукциона
        </el-button>
      </template>
    </el-alert>
  </div>
</template>

<style scoped>
h2 {
  font-size: 1.05rem;
  margin-top: 1.25rem;
}

.intro {
  color: #6b7280;
  font-size: 0.95rem;
  line-height: 1.45;
  margin: 0 0 1rem;
}

.status-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}

.status-meta {
  color: #6b7280;
  font-size: 0.9rem;
}

.mb {
  margin-bottom: 1rem;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.field-hint {
  margin-top: 0.35rem;
  color: #6b7280;
  font-size: 0.8rem;
  line-height: 1.35;
  width: 100%;
}

.settings-form :deep(.el-form-item) {
  margin-bottom: 1.1rem;
}

.details-moved-note {
  margin-top: 1.5rem;
}
</style>
