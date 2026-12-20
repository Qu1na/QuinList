import { createRouter, createWebHistory } from 'vue-router'
import { mayHaveSession } from '@/lib/sessionHint'
import { isEmbedMode, isProjectsModuleVisible } from '@/config/features'
import { notFoundRoute, publicRoutes } from './publicRoutes'

const REDIRECT_KEY = 'quinlist_redirect'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    ...publicRoutes,
    {
      path: '/login',
      name: 'login',
      component: () => import('../views/LoginView.vue'),
      meta: { guest: true },
    },
    {
      path: '/conectar-sizor',
      name: 'conectar-sizor',
      component: () => import('../views/auth/ConnectSizorView.vue'),
      meta: { publicShare: true },
    },
    {
      path: '/reset-password',
      name: 'reset-password',
      component: () => import('../views/ResetPasswordView.vue'),
      meta: { publicShare: true },
    },
    {
      path: '/register',
      name: 'register',
      component: () => import('../views/RegisterView.vue'),
      meta: { guest: true },
    },
    {
      path: '/share/project/:token',
      name: 'share-project',
      component: () => import('../views/SharedProjectView.vue'),
      meta: { publicShare: true },
    },
    {
      path: '/join/:boardSlug/:token',
      name: 'join',
      component: () => import('../views/JoinView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/join/project/:projectId/:token',
      name: 'join-project',
      component: () => import('../views/JoinProjectView.vue'),
      meta: { requiresAuth: true },
    },
    {
      path: '/app',
      component: () => import('@/layouts/AppLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        { path: '', name: 'home', component: () => import('../views/HomeView.vue') },
        { path: 'dev', name: 'dev-inbox', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'inbox' } },
        { path: 'dev/mine', name: 'dev-mine', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'mine' } },
        { path: 'dev/issues', name: 'dev-issues', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'issues' } },
        { path: 'dev/issues/:identifier', name: 'dev-issue', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'issue' } },
        { path: 'dev/apps', name: 'dev-apps', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'apps' } },
        { path: 'dev/notes', name: 'dev-notes', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'notes' } },
        { path: 'dev/automations', name: 'dev-automations', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'automations' } },
        { path: 'dev/boards', name: 'dev-boards', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'boards' } },
        { path: 'dev/cycles', name: 'dev-cycles', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'cycles' } },
        { path: 'dev/projects', name: 'dev-projects', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'projects' } },
        { path: 'dev/github', redirect: '/app/dev/connections' },
        { path: 'dev/connections', name: 'dev-connections', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'connections' } },
        { path: 'dev/agents', name: 'dev-agents', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'agents' } },
        { path: 'dev/summary', name: 'dev-summary', component: () => import('../views/dev/DevWorkspaceView.vue'), meta: { devSection: 'summary' } },
        { path: 'board/:boardId', name: 'board', component: () => import('../views/BoardView.vue') },
        { path: 'calendar', name: 'calendar', component: () => import('../views/CalendarView.vue') },
        { path: 'events', name: 'events', component: () => import('../views/EventsView.vue') },
        { path: 'okrs', name: 'okrs', component: () => import('../views/OkrsView.vue') },
        { path: 'reports', name: 'reports', component: () => import('../views/ReportsView.vue') },
        { path: 'issues', name: 'issues', component: () => import('../views/IssuesView.vue') },
        { path: 'releases', name: 'releases', component: () => import('../views/ReleasesView.vue') },
        { path: 'team', name: 'team', component: () => import('../views/TeamView.vue') },
        { path: 'team/:userId', name: 'team-member', component: () => import('../views/TeamMemberView.vue') },
        { path: 'projects', name: 'projects', component: () => import('../views/ProjectsView.vue') },
        {
          path: 'projects/:projectId',
          name: 'project-detail',
          component: () => import('../views/ProjectDetailView.vue'),
        },
        { path: 'settings', name: 'settings', component: () => import('../views/SettingsView.vue') },
        { path: 'planes', name: 'plans', component: () => import('../views/PlansView.vue') },
        { path: 'ia', name: 'ai', component: () => import('../views/AiView.vue') },
      ],
    },
    // Redirecciones de rutas antiguas
    { path: '/board/:boardId', redirect: (to) => `/app/board/${to.params.boardId}` },
    { path: '/calendar', redirect: '/app/calendar' },
    { path: '/events', redirect: '/app/events' },
    { path: '/okrs', redirect: '/app/okrs' },
    { path: '/reports', redirect: '/app/reports' },
    { path: '/issues', redirect: '/app/issues' },
    { path: '/releases', redirect: '/app/releases' },
    { path: '/team', redirect: '/app/team' },
    { path: '/projects', redirect: '/app/projects' },
    { path: '/settings', redirect: '/app/settings' },
    notFoundRoute,
  ],
  scrollBehavior(to, _from, saved) {
    if (saved) return saved
    if (to.hash) return { el: to.hash, top: 80, behavior: 'smooth' }
    return { top: 0 }
  },
})

router.beforeEach(async (to) => {
  // Visitante anónimo en una página pública de SEO: no hace falta cargar MatuDB.
  if (to.meta.seoPublic && !mayHaveSession()) return true

  const { useAuthStore } = await import('@/stores/auth')
  const auth = useAuthStore()

  if (!auth.isReady) {
    await auth.init()
  }

  if (to.meta.requiresAuth && !auth.isAuthenticated) {
    sessionStorage.setItem(REDIRECT_KEY, to.fullPath)
    return { name: 'login' }
  }

  if (to.name === 'register' && to.query.plan === 'vip' && auth.isAuthenticated) {
    return { name: 'plans', query: { checkout: '1' } }
  }

  if (to.meta.publicShare) {
    return true
  }

  if ((to.meta.guest || to.meta.guestLanding) && auth.isAuthenticated) {
    const redirect = sessionStorage.getItem(REDIRECT_KEY)
    if (redirect) {
      sessionStorage.removeItem(REDIRECT_KEY)
      return redirect
    }
    return { name: 'home' }
  }

  if (!isProjectsModuleVisible() && (to.name === 'projects' || to.name === 'project-detail')) {
    return { name: 'home' }
  }

  if (to.matched.some((record) => record.meta.requiresAuth) && auth.isAuthenticated) {
    void import('@/stores/billing').then(({ useBillingStore }) => useBillingStore().init())
  }

  // Persist embed flag from query for subsequent navigations
  if (typeof window !== 'undefined' && to.query.embed === '1') {
    isEmbedMode()
  }
})

export { REDIRECT_KEY }
export default router
