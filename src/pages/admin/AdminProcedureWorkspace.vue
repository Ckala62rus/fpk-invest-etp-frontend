<script setup>
/**
 * Единый контейнер разделов административной карточки ТЗП.
 * Вкладки сохраняются на месте, пока Vue Router меняет только содержимое ниже.
 */
import { computed } from 'vue';
import { useRoute } from 'vue-router';
import ProcedureSectionTabs from '@/components/admin/ProcedureSectionTabs.vue';

const route = useRoute();
const procedureId = computed(() => route.params.id);
</script>

<template>
  <div class="etp-card">
    <ProcedureSectionTabs :procedure-id="procedureId" />
    <RouterView />
  </div>
</template>
