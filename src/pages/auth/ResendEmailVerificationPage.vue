<script setup>
/**
 * Повторная отправка ссылки подтверждения email для ранее зарегистрированного пользователя.
 */
import { reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import authApi from '@/api/modules/auth';

const formRef = ref(null);
const loading = ref(false);
const submitted = ref(false);

const form = reactive({
    email: '',
});

const rules = {
    email: [
        { required: true, message: 'Укажите email', trigger: 'blur' },
        { type: 'email', message: 'Некорректный email', trigger: 'blur' },
    ],
};

/**
 * Запрашивает новую ссылку подтверждения без раскрытия состояния учётной записи.
 *
 * @returns {Promise<void>}
 */
async function onSubmit() {
    const valid = await formRef.value?.validate().catch(() => false);
    if (!valid) {
        return;
    }

    loading.value = true;
    try {
        const { data } = await authApi.resendEmailVerification({ email: form.email.trim() });
        submitted.value = true;
        ElMessage.success(data.message || 'Если адрес ожидает подтверждения, письмо отправлено.');
    } catch (e) {
        ElMessage.error(e?.response?.data?.message || 'Не удалось отправить письмо. Попробуйте позже.');
    } finally {
        loading.value = false;
    }
}
</script>

<template>
  <div class="text-center mb-10">
    <h1 class="text-dark mb-3">Подтверждение email</h1>
    <div class="text-gray-400 fw-bold fs-6">
      Не получили письмо или ссылка истекла? Укажите email, использованный при регистрации.
    </div>
  </div>

  <template v-if="submitted">
    <p class="text-center">
      Если указанный адрес ожидает подтверждения, на него отправлена новая ссылка.
    </p>
    <p class="text-center muted">
      Проверьте папки «Входящие» и «Спам». Ссылка действует ограниченное время.
    </p>
  </template>

  <el-form
    v-else
    ref="formRef"
    :model="form"
    :rules="rules"
    label-position="top"
    @submit.prevent="onSubmit"
  >
    <el-form-item label="Email" prop="email">
      <el-input v-model="form.email" type="email" size="large" autocomplete="email" />
    </el-form-item>
    <el-button type="primary" native-type="submit" size="large" :loading="loading" class="w-100">
      Отправить новую ссылку
    </el-button>
  </el-form>

  <div class="text-center mt-8 text-gray-400 fw-bold fs-6">
    <router-link :to="{ name: 'login' }" class="link-primary">Вход</router-link>
    ·
    <router-link :to="{ name: 'register' }" class="link-primary">Регистрация</router-link>
  </div>
</template>
