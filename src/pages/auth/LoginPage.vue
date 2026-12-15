<script setup>
/**
 * Единая форма входа контрагентов по ИНН и сотрудников по логину.
 */
import { onUnmounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { useAuthStore } from '@/stores/auth';
import authApi from '@/api/modules/auth';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();

const form = reactive({
    identifier: '',
    password: '',
});

const formRef = ref(null);
const pendingVerificationEmail = ref('');
const resendLoading = ref(false);
const resendCooldown = ref(0);
let resendCooldownTimer = null;

const rules = {
    identifier: [{ required: true, message: 'Укажите ИНН или логин', trigger: 'blur' }],
    password: [{ required: true, message: 'Укажите пароль', trigger: 'blur' }],
};

/**
 * Отправка формы входа.
 * @returns {Promise<void>}
 */
async function onSubmit() {
    const valid = await formRef.value?.validate().catch(() => false);
    if (!valid) {
        return;
    }

    pendingVerificationEmail.value = '';
    resendCooldown.value = 0;
    clearInterval(resendCooldownTimer);
    resendCooldownTimer = null;

    const result = await auth.login({
        identifier: form.identifier.trim(),
        password: form.password,
    });

    if (!result.ok) {
        if (result.accountStatus === 'pending_email' && result.verificationEmail) {
            pendingVerificationEmail.value = result.verificationEmail;
        }

        ElMessage.error(
            result.message
            || 'Не удалось войти. Если email подтверждён — дождитесь одобрения администратора.',
        );
        return;
    }

    ElMessage.success('Вход выполнен');

    const redirect = typeof route.query.redirect === 'string'
        ? route.query.redirect
        : null;

    if (redirect) {
        await router.replace(redirect);
        return;
    }

    await router.replace(
        auth.isAdminArea ? { name: 'admin.dashboard' } : { name: 'cabinet' },
    );
}

/**
 * Отправляет новую ссылку подтверждения после проверки ИНН и пароля на сервере.
 *
 * @returns {Promise<void>}
 */
function startResendCooldown() {
    resendCooldown.value = 30;
    clearInterval(resendCooldownTimer);

    resendCooldownTimer = setInterval(() => {
        resendCooldown.value -= 1;
        if (resendCooldown.value <= 0) {
            clearInterval(resendCooldownTimer);
            resendCooldownTimer = null;
        }
    }, 1000);
}

async function resendEmailVerification() {
    if (!pendingVerificationEmail.value || resendCooldown.value > 0) {
        return;
    }

    resendLoading.value = true;
    try {
        const { data } = await authApi.resendEmailVerification({
            email: pendingVerificationEmail.value,
        });
        startResendCooldown();
        ElMessage.success(data.message || 'Если адрес ожидает подтверждения, письмо отправлено.');
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось отправить письмо. Попробуйте позже.');
    } finally {
        resendLoading.value = false;
    }
}

onUnmounted(() => {
    clearInterval(resendCooldownTimer);
});
</script>

<template>
  <div class="text-center mb-10">
    <h1 class="text-dark mb-3">Вход на ЭТП</h1>
    <div class="text-gray-400 fw-bold fs-4">
      Нет аккаунта?
      <router-link :to="{ name: 'register' }" class="link-primary fw-bolder">
        Регистрация
      </router-link>
    </div>
  </div>

  <el-form
    ref="formRef"
    :model="form"
    :rules="rules"
    label-position="top"
    class="form w-100"
    @submit.prevent="onSubmit"
  >
    <el-form-item label="ИНН или логин" prop="identifier" class="mb-8">
      <el-input
        v-model="form.identifier"
        size="large"
        autocomplete="username"
        placeholder="ИНН контрагента или логин сотрудника"
      />
    </el-form-item>
    <el-form-item prop="password" class="mb-8">
      <template #label>
        <div class="d-flex flex-stack w-100">
          <span>Пароль</span>
          <router-link :to="{ name: 'password.forgot' }" class="link-primary fs-6 fw-bolder">
            Забыли пароль?
          </router-link>
        </div>
      </template>
      <el-input
        v-model="form.password"
        type="password"
        size="large"
        show-password
        autocomplete="current-password"
        placeholder="Пароль"
      />
    </el-form-item>
    <div class="text-center">
      <el-button
        type="primary"
        size="large"
        native-type="submit"
        :loading="auth.isSubmitting"
        class="w-100"
      >
        Войти
      </el-button>
    </div>
  </el-form>

  <div v-if="pendingVerificationEmail" class="alert alert-warning mt-8">
    <p class="mb-3">
      Email ещё не подтверждён. Мы можем отправить новую ссылку на
      <strong>{{ pendingVerificationEmail }}</strong>.
    </p>
    <el-button
      type="warning"
      :loading="resendLoading"
      :disabled="resendCooldown > 0"
      @click="resendEmailVerification"
    >
      {{ resendCooldown > 0
        ? `Письмо отправлено. Повторить через ${resendCooldown} с.`
        : 'Отправить письмо подтверждения повторно' }}
    </el-button>
  </div>

  <div v-if="!pendingVerificationEmail" class="mt-8">
    <router-link :to="{ name: 'email.resend' }" custom v-slot="{ navigate }">
      <el-button class="w-100" size="large" plain @click="navigate">
        Отправить письмо подтверждения повторно
      </el-button>
    </router-link>
  </div>
</template>
