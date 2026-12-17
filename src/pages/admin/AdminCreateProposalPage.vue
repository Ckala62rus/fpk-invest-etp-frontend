<script setup>
/**
 * Создание КП сотрудником от имени выбранного контрагента.
 */
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import adminProposalsApi from '@/api/modules/adminProposals';
import adminUsersApi from '@/api/modules/adminUsers';
import adminProceduresApi from '@/api/modules/adminProcedures';
import { mapLaravelErrorsToFields } from '@/helpers/format';

const route = useRoute();
const router = useRouter();
const procedureId = computed(() => route.params.id);
const loading = ref(false);
const submitting = ref(false);
const procedure = ref(null);
const participants = ref([]);
const customFields = ref([]);
const fieldValues = reactive({});
const form = reactive({ participant_id: null, contract_form_agreed: false });

async function load() {
    loading.value = true;
    try {
        const [procedureResponse, usersResponse] = await Promise.all([
            adminProceduresApi.show(procedureId.value),
            adminUsersApi.list({ role: 'participant', status: 'active', per_page: 100 }),
        ]);
        procedure.value = procedureResponse.data.data ?? null;
        participants.value = Array.isArray(usersResponse.data.data) ? usersResponse.data.data : [];
        customFields.value = Array.isArray(procedure.value?.custom_fields) ? procedure.value.custom_fields : [];
        customFields.value.forEach((field) => { fieldValues[field.id] = fieldValues[field.id] ?? ''; });
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось загрузить данные для КП');
    } finally {
        loading.value = false;
    }
}

function payload() {
    return {
        participant_id: form.participant_id,
        contract_form_agreed: form.contract_form_agreed,
        field_values: customFields.value.map((field) => ({
            procedure_custom_field_id: field.id,
            value: fieldValues[field.id] === '' || fieldValues[field.id] === undefined ? null : String(fieldValues[field.id]),
        })),
    };
}

async function onSubmit() {
    if (!form.participant_id) {
        ElMessage.warning('Выберите контрагента');
        return;
    }
    if (!form.contract_form_agreed) {
        ElMessage.warning('Подтвердите согласие контрагента с формой договора');
        return;
    }
    for (const field of customFields.value) {
        if (field.is_required && (fieldValues[field.id] === '' || fieldValues[field.id] == null)) {
            ElMessage.warning(`Заполните поле «${field.label}»`);
            return;
        }
    }
    submitting.value = true;
    try {
        const { data } = await adminProposalsApi.create(procedureId.value, payload());
        const proposal = data.data ?? {};
        ElMessage.success(data.message || 'КП создано');
        await router.push({ name: 'admin.proposals.show', params: { id: procedureId.value, proposalId: proposal.id } });
    } catch (e) {
        const errors = mapLaravelErrorsToFields(e?.response?.data?.errors || [e?.response?.data?.message]);
        ElMessage.error(errors._form || Object.values(errors)[0] || 'Не удалось создать КП');
    } finally {
        submitting.value = false;
    }
}

onMounted(load);
</script>

<template>
  <div v-loading="loading">
    <div class="head">
      <div>
        <h1>Создать КП</h1>
        <p v-if="procedure" class="muted">{{ procedure.number }} — {{ procedure.title }}</p>
      </div>
      <el-button @click="router.push({ name: 'admin.proposals', params: { id: procedureId } })">К списку КП</el-button>
    </div>

    <el-form label-position="top">
      <el-form-item label="Контрагент" required>
        <el-select v-model="form.participant_id" filterable style="width: 100%" placeholder="Выберите контрагента">
          <el-option v-for="participant in participants" :key="participant.id" :label="participant.profile?.name || participant.inn || participant.email" :value="participant.id">
            <span>{{ participant.profile?.name || participant.email }}</span>
            <span class="option-meta">{{ participant.inn || participant.email }}</span>
          </el-option>
        </el-select>
      </el-form-item>
      <template v-for="field in customFields" :key="field.id">
        <el-form-item :label="field.label + (field.is_required ? ' *' : '')">
          <el-select v-if="field.field_type === 'select'" v-model="fieldValues[field.id]" clearable style="width: 100%">
            <el-option v-for="option in (field.options || [])" :key="option" :label="option" :value="option" />
          </el-select>
          <el-switch v-else-if="field.field_type === 'boolean'" v-model="fieldValues[field.id]" active-value="1" inactive-value="0" />
          <el-input v-else-if="field.field_type === 'number' || field.field_type === 'decimal'" v-model="fieldValues[field.id]" type="number" />
          <el-date-picker v-else-if="field.field_type === 'date'" v-model="fieldValues[field.id]" type="date" value-format="YYYY-MM-DD" style="width: 100%" />
          <el-input v-else v-model="fieldValues[field.id]" type="textarea" :rows="2" />
        </el-form-item>
      </template>
      <el-checkbox v-model="form.contract_form_agreed">Контрагент согласен с формой договора</el-checkbox>
    </el-form>
    <div class="actions">
      <el-button type="primary" :loading="submitting" @click="onSubmit">Создать КП</el-button>
      <el-button @click="router.push({ name: 'admin.proposals', params: { id: procedureId } })">Отмена</el-button>
    </div>
  </div>
</template>

<style scoped>
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1rem; margin-bottom: 1rem; }
.muted, .option-meta { color: #6b7280; }
.option-meta { float: right; margin-left: 1rem; }
.actions { display: flex; gap: .5rem; margin-top: 1.25rem; }
</style>
