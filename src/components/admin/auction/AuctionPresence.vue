<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import adminAuctionApi from '@/api/modules/adminAuction';

const props = defineProps({ procedureId: { type: [Number, String], required: true } });
const data = ref(null);
const loading = ref(false);
let refreshTimer;

const online = computed(() => data.value?.online || []);
const neverVisited = computed(() => data.value?.invited_never_visited || []);

async function load() {
    if (!props.procedureId) return;
    loading.value = true;
    try {
        const response = await adminAuctionApi.presence(props.procedureId);
        data.value = response.data.data ?? null;
    } catch (e) {
        data.value = null;
        ElMessage.error(e?.response?.data?.message || 'Не удалось загрузить присутствие участников');
    } finally {
        loading.value = false;
    }
}

function restartRefresh() {
    clearInterval(refreshTimer);
    refreshTimer = setInterval(load, 30_000);
}

watch(() => props.procedureId, () => { load(); restartRefresh(); }, { immediate: true });
onMounted(restartRefresh);
onUnmounted(() => clearInterval(refreshTimer));
</script>

<template>
  <section class="auction-detail-section presence-section" v-loading="loading">
    <div class="section-heading">
      <div>
        <p class="eyebrow">Присутствие</p>
        <h2>Участники онлайн</h2>
        <p class="section-note">Снимок обновляется каждые 30 секунд.</p>
      </div>
      <el-button text type="primary" @click="load">Обновить</el-button>
    </div>

    <div class="presence-summary">
      <div class="online-counter"><strong>{{ data?.online_count ?? online.length }}</strong><span>сейчас онлайн</span></div>
      <div class="presence-copy">Приглашённые участники, которые находятся на странице аукциона.</div>
    </div>

    <el-row :gutter="16" class="presence-lists">
      <el-col :md="12" :xs="24">
        <div class="presence-list online-list">
          <h3>В аукционе сейчас <el-tag type="success" size="small">{{ online.length }}</el-tag></h3>
          <div v-if="online.length" class="person-list">
            <div v-for="person in online" :key="person.id || person.email" class="person-row">
              <div class="person-mark">{{ (person.organization_name || person.name || person.email || '?').slice(0, 1) }}</div>
              <div><strong>{{ person.organization_name || person.name || 'Участник' }}</strong><span>{{ person.email || 'Email не указан' }}<template v-if="person.phone"> · {{ person.phone }}</template></span></div>
            </div>
          </div>
          <p v-else class="empty-note">Сейчас никто не находится на странице аукциона.</p>
        </div>
      </el-col>
      <el-col :md="12" :xs="24">
        <div class="presence-list">
          <h3>Ещё не заходили <el-tag type="info" size="small">{{ neverVisited.length }}</el-tag></h3>
          <div v-if="neverVisited.length" class="person-list">
            <div v-for="person in neverVisited" :key="person.id || person.email" class="person-row muted-person">
              <div class="person-mark">{{ (person.organization_name || person.name || person.email || '?').slice(0, 1) }}</div>
              <div><strong>{{ person.organization_name || person.name || 'Участник' }}</strong><span>{{ person.email || 'Email не указан' }}</span></div>
            </div>
          </div>
          <p v-else class="empty-note">Все приглашённые участники уже посещали аукцион.</p>
        </div>
      </el-col>
    </el-row>
  </section>
</template>

<style scoped>
.presence-summary { display: flex; align-items: center; gap: 1rem; padding: 1rem; background: linear-gradient(110deg, #eff6ff, #f8fafc); border: 1px solid #dbeafe; border-radius: 12px; margin-bottom: 1rem; }
.online-counter { display: grid; min-width: 90px; color: #1d4ed8; }
.online-counter strong { font-size: 1.8rem; line-height: 1; }
.online-counter span, .presence-copy, .person-row span, .empty-note { color: #64748b; font-size: .82rem; }
.presence-lists { row-gap: 1rem; }
.presence-list { height: 100%; padding: 1rem; border: 1px solid #e2e8f0; border-radius: 12px; }
.online-list { border-top: 3px solid #22c55e; }
h3 { font-size: .9rem; margin: 0 0 .85rem; display: flex; align-items: center; gap: .5rem; }
.person-list { display: grid; gap: .7rem; }
.person-row { display: flex; gap: .65rem; align-items: center; }
.person-row > div:last-child { display: grid; gap: .1rem; min-width: 0; }
.person-row strong, .person-row span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.person-mark { display: grid; place-items: center; flex: 0 0 29px; width: 29px; height: 29px; color: #1d4ed8; font-size: .75rem; font-weight: 700; text-transform: uppercase; background: #dbeafe; border-radius: 50%; }
.muted-person .person-mark { color: #64748b; background: #e2e8f0; }
.empty-note { margin: 0; line-height: 1.5; }
</style>
