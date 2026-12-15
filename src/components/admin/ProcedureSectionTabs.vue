<script setup>
/**
 * Вкладки разделов одной ТЗП в административной части.
 */
import { computed, onMounted, ref, watch } from 'vue';
import adminProceduresApi from '@/api/modules/adminProcedures';

const props = defineProps({
    procedureId: {
        type: [Number, String],
        required: true,
    },
    procedureType: {
        type: String,
        default: '',
    },
});

const loadedProcedureType = ref('');
const isAuction = computed(() => (props.procedureType || loadedProcedureType.value) === 'auction');

/**
 * Получает тип процедуры, чтобы вкладка лотов не отображалась для запроса КП.
 * @returns {Promise<void>}
 */
async function loadProcedureType() {
    if (props.procedureType) {
        return;
    }

    try {
        const { data } = await adminProceduresApi.show(props.procedureId);
        loadedProcedureType.value = data.data?.type || '';
    } catch {
        loadedProcedureType.value = '';
    }
}

onMounted(loadProcedureType);
watch(() => props.procedureId, loadProcedureType);
watch(() => props.procedureType, loadProcedureType);
</script>

<template>
  <nav class="procedure-section-tabs" aria-label="Разделы процедуры">
    <RouterLink
      :to="{ name: 'admin.procedures.show', params: { id: procedureId } }"
      class="procedure-section-tab"
    >
      Карточка
    </RouterLink>
    <RouterLink
      v-if="!isAuction"
      :to="{ name: 'admin.proposals', params: { id: procedureId } }"
      class="procedure-section-tab"
    >
      КП процедуры
    </RouterLink>
    <RouterLink
      v-if="isAuction"
      :to="{ name: 'admin.lots', params: { id: procedureId } }"
      class="procedure-section-tab"
    >
      Лоты
    </RouterLink>
    <RouterLink
      :to="{ name: 'admin.customFields', params: { id: procedureId } }"
      class="procedure-section-tab"
    >
      Настраиваемые поля
    </RouterLink>
    <RouterLink
      :to="{ name: 'admin.procedureExtraConditions', params: { id: procedureId } }"
      class="procedure-section-tab"
    >
      Доп. условия
    </RouterLink>
    <RouterLink
      :to="{ name: 'admin.changeLogs', params: { id: procedureId } }"
      class="procedure-section-tab"
    >
      Согласование правок
    </RouterLink>
  </nav>
</template>

<style scoped>
.procedure-section-tabs {
  display: flex;
  gap: 0.25rem;
  overflow-x: auto;
  margin: 1rem 0 1.5rem;
  padding: 0 0.25rem;
  border-bottom: 1px solid var(--bs-gray-300, #dfe3e8);
}

.procedure-section-tab {
  position: relative;
  flex: 0 0 auto;
  padding: 0.7rem 0.85rem;
  color: var(--bs-gray-700, #4b5563);
  font-size: 0.9rem;
  font-weight: 600;
  line-height: 1.2;
  text-decoration: none;
  white-space: nowrap;
  transition: color 0.15s ease;
}

.procedure-section-tab:hover {
  color: var(--bs-primary, #009ef7);
}

.procedure-section-tab::after {
  position: absolute;
  right: 0.85rem;
  bottom: -1px;
  left: 0.85rem;
  height: 2px;
  background: transparent;
  content: '';
}

.procedure-section-tab.router-link-exact-active {
  color: var(--bs-primary, #009ef7);
}

.procedure-section-tab.router-link-exact-active::after {
  background: currentColor;
}

.procedure-section-tab:focus-visible {
  outline: 2px solid var(--bs-primary, #009ef7);
  outline-offset: -2px;
}
</style>
