<script setup>
/**
 * Админка: внутренние учётные записи ЭТП.
 * Только super_admin может создавать сотрудников, блокировать их и менять роли.
 */
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { Edit, Lock, Setting, Unlock } from '@element-plus/icons-vue';
import adminEmployeesApi from '@/api/modules/adminEmployees';
import adminUsersApi from '@/api/modules/adminUsers';
import { ROLES, roleLabel } from '@/constants/roles';
import { userStatusLabel } from '@/constants/admin';
import { formatDateTime } from '@/helpers/format';
import EtpIconButton from '@/components/ui/EtpIconButton.vue';

const EMPLOYEE_ROLES = Object.freeze([
    { value: ROLES.TRADE_ADMIN, label: roleLabel(ROLES.TRADE_ADMIN) },
    { value: ROLES.AUDITOR, label: roleLabel(ROLES.AUDITOR) },
    { value: ROLES.SUPER_ADMIN, label: roleLabel(ROLES.SUPER_ADMIN) },
]);

const loading = ref(false);
const saving = ref(false);
const dialogVisible = ref(false);
const items = ref([]);
const search = ref('');
const form = reactive({ name: '', login: '', email: '', password: '', password_confirmation: '', roles: [ROLES.TRADE_ADMIN] });
const editVisible = ref(false);
const editSaving = ref(false);
const editEmployeeId = ref(null);
const editForm = reactive({ name: '', login: '', email: '' });
const blockVisible = ref(false);
const blockUserId = ref(null);
const blockForm = reactive({ reason: '', blocked_until: '' });
const rolesVisible = ref(false);
const rolesUserId = ref(null);
const rolesSelected = ref([]);
const total = computed(() => items.value.length);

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
    Object.assign(form, { name: '', login: '', email: '', password: '', password_confirmation: '', roles: [ROLES.TRADE_ADMIN] });
    dialogVisible.value = true;
}

async function createEmployee() {
    if (!form.name.trim() || !form.login || !form.email || !form.password || !form.password_confirmation || !form.roles.length) {
        ElMessage.warning('Заполните ФИО, логин, email, пароль и роль');
        return;
    }
    saving.value = true;
    try {
        const { data } = await adminEmployeesApi.create({ ...form, name: form.name.trim() });
        dialogVisible.value = false;
        ElMessage.success(data.message || 'Сотрудник создан');
        await load();
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось создать сотрудника');
    } finally {
        saving.value = false;
    }
}

function openEdit(row) {
    editEmployeeId.value = row.id;
    editForm.name = row.profile?.name || '';
    editForm.login = row.login || '';
    editForm.email = row.email || '';
    editVisible.value = true;
}

async function updateEmployee() {
    if (!editForm.name.trim() || !editForm.login || !editForm.email) {
        ElMessage.warning('Заполните ФИО, логин и email');
        return;
    }
    editSaving.value = true;
    try {
        const { data } = await adminEmployeesApi.update(editEmployeeId.value, { ...editForm, name: editForm.name.trim() });
        editVisible.value = false;
        ElMessage.success(data.message || 'Данные сотрудника обновлены');
        await load();
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось обновить данные сотрудника');
    } finally {
        editSaving.value = false;
    }
}

function openBlock(row) {
    blockUserId.value = row.id;
    blockForm.reason = '';
    blockForm.blocked_until = '';
    blockVisible.value = true;
}

async function submitBlock() {
    try {
        await adminUsersApi.block(blockUserId.value, {
            reason: blockForm.reason,
            blocked_until: blockForm.blocked_until || null,
        });
        blockVisible.value = false;
        ElMessage.success('Сотрудник заблокирован');
        await load();
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось заблокировать сотрудника');
    }
}

async function onUnblock(id) {
    try {
        await adminUsersApi.unblock(id);
        ElMessage.success('Сотрудник разблокирован');
        await load();
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось разблокировать сотрудника');
    }
}

function openRoles(row) {
    rolesUserId.value = row.id;
    rolesSelected.value = Array.isArray(row.roles)
        ? row.roles.filter((role) => EMPLOYEE_ROLES.some((item) => item.value === role))
        : [];
    rolesVisible.value = true;
}

function onToggleRole(slug, checked) {
    const enabled = checked === true || checked === slug;
    if (enabled && !rolesSelected.value.includes(slug)) {
        rolesSelected.value.push(slug);
        return;
    }
    if (!enabled) {
        rolesSelected.value = rolesSelected.value.filter((role) => role !== slug);
    }
}

async function submitRoles() {
    if (!rolesSelected.value.length) {
        ElMessage.warning('Выберите хотя бы одну роль');
        return;
    }
    try {
        await adminUsersApi.assignRoles(rolesUserId.value, rolesSelected.value);
        rolesVisible.value = false;
        ElMessage.success('Права сотрудника обновлены');
        await load();
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось обновить права сотрудника');
    }
}

onMounted(load);
</script>

<template>
  <div class="etp-card employees-page" v-loading="loading">
    <div class="page-head">
      <div>
        <p class="page-kicker">Внутренний доступ</p>
        <h1>Сотрудники</h1>
        <p class="page-description">Управляйте внутренними учётными записями, доступом и ролями ЭТП.</p>
      </div>
      <div class="page-head-actions">
        <div class="page-total">Всего: <strong>{{ total }}</strong></div>
        <el-button type="primary" @click="openCreate">Добавить сотрудника</el-button>
      </div>
    </div>

    <el-form inline class="filters" @submit.prevent="load">
      <el-form-item label="Поиск">
        <el-input v-model="search" placeholder="ФИО, логин или email" clearable @clear="load" />
      </el-form-item>
      <el-button type="primary" @click="load">Найти</el-button>
    </el-form>

    <el-table :data="items" empty-text="Сотрудники не найдены" style="width: 100%">
      <el-table-column label="ФИО" min-width="220">
        <template #default="{ row }">{{ row.profile?.name || '—' }}</template>
      </el-table-column>
      <el-table-column prop="login" label="Логин" min-width="160" />
      <el-table-column prop="email" label="Email" min-width="220" />
      <el-table-column label="Роли" min-width="230">
        <template #default="{ row }">
          <el-tag v-for="role in (row.roles || [])" :key="role" size="small" class="tag">
            {{ roleLabel(role) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="Статус" width="145">
        <template #default="{ row }">
          <el-tag size="small" :type="row.status === 'active' ? 'success' : 'danger'">
            {{ userStatusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="Создан" width="175" class-name="optional-column" label-class-name="optional-column">
        <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
      </el-table-column>
      <el-table-column label="Действия" width="150" fixed="right">
        <template #default="{ row }">
          <div class="etp-table-actions">
            <EtpIconButton title="Изменить сведения о сотруднике" @click="openEdit(row)">
              <Edit />
            </EtpIconButton>
            <EtpIconButton
              v-if="row.status !== 'blocked'"
              type="danger"
              title="Заблокировать"
              @click="openBlock(row)"
            >
              <Lock />
            </EtpIconButton>
            <EtpIconButton
              v-else
              type="warning"
              title="Разблокировать"
              @click="onUnblock(row.id)"
            >
              <Unlock />
            </EtpIconButton>
            <EtpIconButton title="Выдать права" @click="openRoles(row)">
              <Setting />
            </EtpIconButton>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialogVisible" title="Добавить сотрудника" width="480px" :close-on-click-modal="false">
      <el-form label-position="top">
        <el-form-item label="ФИО" required><el-input v-model="form.name" placeholder="Например: Иванов Иван Иванович" /></el-form-item>
        <el-form-item label="Логин" required><el-input v-model="form.login" placeholder="Например: ivanov.i" /></el-form-item>
        <el-form-item label="Email" required><el-input v-model="form.email" /></el-form-item>
        <el-form-item label="Пароль" required><el-input v-model="form.password" type="password" show-password /></el-form-item>
        <el-form-item label="Повторите пароль" required><el-input v-model="form.password_confirmation" type="password" show-password /></el-form-item>
        <el-form-item label="Роли" required>
          <el-checkbox-group v-model="form.roles">
            <el-checkbox v-for="role in EMPLOYEE_ROLES" :key="role.value" :label="role.value">{{ role.label }}</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
      </el-form>
      <template #footer><el-button :disabled="saving" @click="dialogVisible = false">Отмена</el-button><el-button type="primary" :loading="saving" @click="createEmployee">Создать</el-button></template>
    </el-dialog>

    <el-dialog v-model="editVisible" title="Изменить сведения о сотруднике" width="480px" :close-on-click-modal="false">
      <el-form label-position="top" @submit.prevent="updateEmployee">
        <el-form-item label="ФИО" required>
          <el-input v-model="editForm.name" placeholder="Например: Иванов Иван Иванович" />
        </el-form-item>
        <el-form-item label="Логин" required>
          <el-input v-model="editForm.login" placeholder="Например: ivanov.i" />
        </el-form-item>
        <el-form-item label="Email" required>
          <el-input v-model="editForm.email" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button :disabled="editSaving" @click="editVisible = false">Отмена</el-button>
        <el-button type="primary" :loading="editSaving" @click="updateEmployee">Сохранить</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="blockVisible" title="Блокировка сотрудника" width="420px">
      <el-form label-position="top">
        <el-form-item label="Причина" required>
          <el-input v-model="blockForm.reason" type="textarea" :rows="3" />
        </el-form-item>
        <el-form-item label="До (необязательно)">
          <el-date-picker v-model="blockForm.blocked_until" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" style="width: 100%" />
        </el-form-item>
      </el-form>
      <template #footer><el-button @click="blockVisible = false">Отмена</el-button><el-button type="danger" @click="submitBlock">Заблокировать</el-button></template>
    </el-dialog>

    <el-dialog v-model="rolesVisible" title="Права сотрудника" width="420px">
      <p class="dialog-hint">Выберите роли, определяющие доступ сотрудника к разделам ЭТП.</p>
      <div class="roles-group">
        <el-checkbox
          v-for="role in EMPLOYEE_ROLES"
          :key="role.value"
          :model-value="rolesSelected.includes(role.value)"
          @change="(checked) => onToggleRole(role.value, checked)"
        >
          {{ role.label }}
        </el-checkbox>
      </div>
      <template #footer><el-button @click="rolesVisible = false">Отмена</el-button><el-button type="primary" @click="submitRoles">Сохранить права</el-button></template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1.5rem;
  margin-bottom: 1.5rem;
  padding-bottom: 1.25rem;
  border-bottom: 1px solid #e9edf3;
}

.page-kicker {
  margin: 0 0 0.35rem;
  color: #7e8299;
  font-size: 0.75rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.page-head h1 { margin: 0; }
.page-description, .dialog-hint { margin: 0.45rem 0 0; color: #7e8299; }
.page-head-actions { display: flex; align-items: center; gap: 0.75rem; }
.page-total { padding: 0.5rem 0.75rem; color: #5e6278; background: #f5f8fa; border-radius: 0.475rem; font-size: 0.875rem; white-space: nowrap; }
.filters { display: flex; align-items: flex-end; gap: 0.75rem; margin-bottom: 1.25rem; }
.filters :deep(.el-form-item) { flex: 1 1 320px; margin-right: 0; margin-bottom: 0; }
.filters :deep(.el-input) { width: 100%; }
.tag { margin-right: 0.25rem; }
.roles-group { display: flex; flex-direction: column; gap: 0.5rem; align-items: flex-start; margin-top: 1rem; }

@media (max-width: 900px) {
  .optional-column { display: none; }
}

@media (max-width: 767px) {
  .page-head, .page-head-actions, .filters { align-items: stretch; flex-direction: column; }
  .page-head-actions { width: 100%; }
  .page-total { text-align: center; }
  .filters :deep(.el-form-item), .filters :deep(.el-button) { width: 100%; }
}
</style>
