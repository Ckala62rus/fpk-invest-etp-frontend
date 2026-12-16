<script setup>
defineProps({
    lots: { type: Array, default: () => [] },
});
</script>

<template>
  <section class="auction-detail-section">
    <div class="section-heading">
      <div>
        <p class="eyebrow">Итоги торгов</p>
        <h2>Победители по лотам</h2>
      </div>
      <el-tag v-if="lots.length" type="success" effect="plain">{{ lots.length }}</el-tag>
    </div>

    <el-table v-if="lots.length" :data="lots" size="small" class="details-table">
      <el-table-column prop="name" label="Лот" min-width="180" />
      <el-table-column label="Итоговая цена" width="130">
        <template #default="{ row }">{{ row.current_price ?? row.start_price }}</template>
      </el-table-column>
      <el-table-column label="ИНН" width="130">
        <template #default="{ row }">{{ row.winner?.inn || '—' }}</template>
      </el-table-column>
      <el-table-column label="Организация / ФИО" min-width="200">
        <template #default="{ row }">{{ row.winner?.organization_name || '—' }}</template>
      </el-table-column>
      <el-table-column label="Email" min-width="190">
        <template #default="{ row }">{{ row.winner?.email || '—' }}</template>
      </el-table-column>
    </el-table>
    <el-empty v-else :image-size="56" description="Победители появятся после завершения торгов" />
  </section>
</template>
