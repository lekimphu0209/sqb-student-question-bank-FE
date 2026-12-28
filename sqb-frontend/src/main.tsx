import React, { Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router-dom'
import { queryClient } from '@/lib/queryClient'
import { lastUserId, syncAuthAcrossTabs, useAuthStore } from '@/store/auth'
import { rememberPath } from '@/lib/returnTo'
import { reloadOnStaleChunk } from '@/lib/appVersion'
import Layout from '@/components/Layout'
import LoginPage from '@/pages/LoginPage'
import HomePage from '@/pages/HomePage'
// Các trang phụ lazy-load — giảm bundle chính, tải theo nhu cầu khi điều hướng
const PostDetailPage = React.lazy(() => import('@/pages/PostDetailPage'))
const ProfilePage = React.lazy(() => import('@/pages/ProfilePage'))
const ProposePage = React.lazy(() => import('@/pages/ProposePage'))
const MySubmissionsPage = React.lazy(() => import('@/pages/MySubmissionsPage'))
const SubmissionDetailPage = React.lazy(() => import('@/pages/SubmissionDetailPage'))
const SearchPage = React.lazy(() => import('@/pages/SearchPage'))
const FriendsPage = React.lazy(() => import('@/pages/FriendsPage'))
const NotificationsPage = React.lazy(() => import('@/pages/NotificationsPage'))
const MessagesPage = React.lazy(() => import('@/pages/MessagesPage'))
const BlockedPage = React.lazy(() => import('@/pages/BlockedPage'))
const PushSettingsPage = React.lazy(() => import('@/pages/PushSettingsPage'))
const SecurityPage = React.lazy(() => import('@/pages/SecurityPage'))
const DevicesPage = React.lazy(() => import('@/pages/DevicesPage'))
const PracticePage = React.lazy(() => import('@/pages/PracticePage'))
const PracticeCatalogPage = React.lazy(() => import('@/pages/PracticeCatalogPage'))
const GamesPage = React.lazy(() => import('@/pages/GamesPage'))
const ShopPage = React.lazy(() => import('@/pages/ShopPage'))
const LecturerRewardsPage = React.lazy(() => import('@/pages/LecturerRewardsPage'))
const LecturerReviewPage = React.lazy(() => import('@/pages/LecturerReviewPage'))
const LecturerReviewDetailPage = React.lazy(() => import('@/pages/LecturerReviewDetailPage'))
const ExamsPage = React.lazy(() => import('@/pages/ExamsPage'))
const LecturerClassesPage = React.lazy(() => import('@/pages/LecturerClassesPage'))
const ExamNewPage = React.lazy(() => import('@/pages/ExamNewPage'))
const VideosPage = React.lazy(() => import('@/pages/VideosPage'))
const AdminAccountsPage = React.lazy(() => import('@/pages/AdminAccountsPage'))
const AdminSemestersPage = React.lazy(() => import('@/pages/AdminSemestersPage'))
const AdminClassesPage = React.lazy(() => import('@/pages/AdminClassesPage'))
const AdminBadgesPage = React.lazy(() => import('@/pages/AdminBadgesPage'))
const AdminReportsPage = React.lazy(() => import('@/pages/AdminReportsPage'))
const AdminReportDetailPage = React.lazy(() => import('@/pages/AdminReportDetailPage'))
const NotFoundPage = React.lazy(() => import('@/pages/NotFoundPage'))
import { ErrorBox, PageLoader } from '@/components/ui'
import ErrorBoundary, { RouteError } from '@/components/ErrorBoundary'
import ToastHost from '@/components/Toast'
import UpdateNotice from '@/components/UpdateNotice'
import { initTheme } from '@/lib/theme'
import './index.css'

// Áp theme (light/dark) trước khi render
initTheme()
syncAuthAcrossTabs()
reloadOnStaleChunk()

// Bọc trang lazy trong Suspense với spinner giữa màn
const S = (el: React.ReactElement) => (
  <Suspense fallback={<PageLoader />}>{el}</Suspense>
)

function RequireAuth() {
  const token = useAuthStore((s) => s.accessToken)
  const { pathname, search } = useLocation()
  if (token) return <Outlet />
  rememberPath(pathname + search, lastUserId())
  return <Navigate to="/login" replace />
}

function RequireLecturer() {
  const role = useAuthStore((s) => s.user?.role)
  if (role === 'LECTURER' || role === 'ADMIN') return <Outlet />
  return <ErrorBox error={new Error('Trang này chỉ dành cho giảng viên.')} />
}

function RequireAdmin() {
  const role = useAuthStore((s) => s.user?.role)
  if (role === 'ADMIN') return <Outlet />
  return <ErrorBox error={new Error('Trang này chỉ dành cho quản trị viên.')} />
}

const router = createBrowserRouter([
  { path: '/login', element: <LoginPage />, errorElement: <RouteError /> },
  {
    element: <RequireAuth />,
    errorElement: <RouteError />,
    children: [
      {
        element: <Layout />,
        errorElement: <RouteError />,
        children: [
          { path: '/', element: <HomePage /> },
          { path: '/search', element: S(<SearchPage />) },
          { path: '/friends', element: S(<FriendsPage />) },
          { path: '/notifications', element: S(<NotificationsPage />) },
          { path: '/messages', element: S(<MessagesPage />) },
          { path: '/messages/:id', element: S(<MessagesPage />) },
          { path: '/posts/:id', element: S(<PostDetailPage />) },
          { path: '/videos', element: S(<VideosPage />) },
          { path: '/me', element: S(<ProfilePage />) },
          { path: '/users/:userId', element: S(<ProfilePage />) },
          { path: '/questions/propose', element: S(<ProposePage />) },
          { path: '/questions/my-submissions', element: S(<MySubmissionsPage />) },
          { path: '/questions/my-submissions/:sessionId', element: S(<SubmissionDetailPage />) },
          { path: '/sessions/:id/practice', element: S(<PracticePage />) },
          { path: '/practice', element: S(<PracticeCatalogPage />) },
          { path: '/games', element: S(<GamesPage />) },
          { path: '/shop', element: S(<ShopPage />) },
          { path: '/settings/blocked', element: S(<BlockedPage />) },
          { path: '/settings/push', element: S(<PushSettingsPage />) },
          { path: '/settings/devices', element: S(<DevicesPage />) },
          { path: '/settings/security', element: S(<SecurityPage />) },
          {
            element: <RequireLecturer />,
            children: [
              { path: '/lecturer/classes', element: S(<LecturerClassesPage />) },
              { path: '/lecturer/review', element: S(<LecturerReviewPage />) },
              { path: '/lecturer/review/:sessionId', element: S(<LecturerReviewDetailPage />) },
              { path: '/lecturer/rewards', element: S(<LecturerRewardsPage />) },
              { path: '/lecturer/exams', element: S(<ExamsPage />) },
              { path: '/lecturer/exams/new', element: S(<ExamNewPage />) },
            ],
          },
          {
            path: '/admin',
            element: <RequireAdmin />,
            children: [
              { index: true, element: <Navigate to="/admin/accounts" replace /> },
              { path: 'accounts', element: S(<AdminAccountsPage />) },
              { path: 'semesters', element: S(<AdminSemestersPage />) },
              { path: 'classes', element: S(<AdminClassesPage />) },
              { path: 'badges', element: S(<AdminBadgesPage />) },
              { path: 'reports', element: S(<AdminReportsPage />) },
              { path: 'reports/:id', element: S(<AdminReportDetailPage />) },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: S(<NotFoundPage />) },
])

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ToastHost />
        <UpdateNotice />
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)
