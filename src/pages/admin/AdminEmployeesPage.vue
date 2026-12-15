<script setup>
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import adminEmployeesApi from '@/api/modules/adminEmployees';
import { roleLabel } from '@/constants/roles';
import { formatDateTime } from '@/helpers/format';

const loading = ref(false);
const saving = ref(false);
const dialogVisible = ref(false);
const items = ref([]);
const search = ref('');
const form = reactive({ login: '', email: '', password: '', password_confirmation: '', roles: ['trade_admin'] });

async function load() {
    loading.value = true;
    try {
        const { data } = await adminEmployeesApi.list({ search: search.value || undefined });
        items.value = Array.isArray(data.data) ? data.data : [];
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось загрузить сотрудников');
    } finally {
        loading.value = false;
    }
}

function openCreate() {
    Object.assign(form, { login: '', email: '', password: '', password_confirmation: '', roles: ['trade_admin'] });
    dialogVisible.value = true;
}

async function createEmployee() {
    if (!form.login || !form.email || !form.password || !form.password_confirmation || !form.roles.length) {
        ElMessage.warning('Заполните логин, email, пароль и роль');
        return;
    }
    saving.value = true;
    try {
        const { data } = await adminEmployeesApi.create(form);
        dialogVisible.value = false;
        ElMessage.success(data.message || 'Сотрудник создан');
        await load();
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось создать сотрудника');
    } finally {
        saving.value = false;
    }
}

onMounted(load);
</script>

<template>
  <div class="etp-card" v-loading="loading">
    <div class="page-head">
      <div>
        <h1>Сотрудники</h1>
        <p class="muted">Внутренние учётные записи ЭТП. Вход выполняется по логину и паролю.</p>
      </div>
      <el-button type="primary" @click="openCreate">Добавить сотрудника</el-button>
    </div>
    <div class="filters">
      <el-input v-model="search" placeholder="Логин или email" clearable @keyup.enter="load" @clear="load" />
      <el-button @click="load">Найти</el-button>
    </div>
    <el-table :data="items" empty-text="Сотрудники не найдены">
      <el-table-column prop="login" label="Логин" min-width="150" />
      <el-table-column prop="email" label="Email" min-width="220" />
      <el-table-column label="Роли" min-width="180"><template #default="{ row }">{{ (row.roles || []).map(roleLabel).join(', ') || '—' }}</template></el-table-column>
      <el-table-column prop="status" label="Статус" width="120" />
      <el-table-column label="Создан" width="180"><template #default="{ row }">{{ formatDateTime(row.created_at) }}</template></el-table-column>
    </el-table>
    <el-dialog v-model="dialogVisible" title="Добавить сотрудника" width="480px" :close-on-click-modal="false">
      <el-form label-position="top">
        <el-form-item label="Логин" required><el-input v-model="form.login" placeholder="Например: ivanov.i" /></el-form-item>
        <el-form-item label="Email" required><el-input v-model="form.email" /></el-form-item>
        <el-form-item label="Пароль" required><el-input v-model="form.password" type="password" show-password /></el-form-item>
        <el-form-item label="Повторите пароль" required><el-input v-model="form.password_confirmation" type="password" show-password /></el-form-item>
        <el-form-item label="Роли" required><el-checkbox-group v-model="form.roles"><el-checkbox label="trade_admin">Администратор торгов</el-checkbox><el-checkbox label="auditor">Аудитор</el-checkbox><el-checkbox label="super_admin">Главный администратор</el-checkbox></el-checkbox-group></el-form-item>
      </el-form>
      <template #footer><el-button :disabled="saving" @click="dialogVisible = false">Отмена</el-button><el-button type="primary" :loading="saving" @click="createEmployee">Создать</el-button></template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-head { display:flex; justify-content:space-between; gap:1rem; align-items:flex-start; margin-bottom:1rem; }
.muted { color:#6b7280; margin:0; }
.filters { display:flex; gap:.75rem; margin-bottom:1rem; max-width:480px; }
</style>
