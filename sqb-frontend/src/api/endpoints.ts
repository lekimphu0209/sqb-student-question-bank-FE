import { api, get, post, postOnce, postWithoutCookies, put, del, patch } from './client'
import type {
  AuthUser,
} from '@/store/auth'
import type {
  AdminBadge,
  AdminReport,
  AdminReportDetail,
  AnswerResult,
  BadgeAccount,
  BadgeBody,
  BulkImportResult,
  BulkUser,
  ClassImportResult,
  IssuedCredential,
  ModerationAction,
  NewUserRole,
  Semester,
  BadgeCatalog,
  BlockedUser,
  ChatMessage,
  CheckInResult,
  CheckInStatus,
  ClassStudent,
  Comment,
  Conversation,
  ConversationList,
  ConvMember,
  ConvMembersPage,
  CourseClass,
  CursorPage,
  ExamDetail,
  Game6Session,
  Device,
  ExamExport,
  ExamItem,
  FeedItem,
  FriendItem,
  FriendsPage,
  FriendRequestsPage,
  FollowUser,
  GameClassInfo,
  GamePrediction,
  InventoryResponse,
  Leaderboard,
  LecturerInfo,
  MediaPurpose,
  MediaUploadResult,
  MessageList,
  MyBadge,
  NotificationList,
  Pagination,
  PendingSession,
  Post,
  PracticeCatalogItem,
  PracticeQuestion,
  PresignFile,
  PresignedUrl,
  Profile,
  ProposeQuestion,
  PushSettings,
  QuestionRatings,
  QuestionStats,
  AiRefineResult,
  BankSummary,
  Difficulty,
  DuplicateMatch,
  GroupCandidate,
  GroupInvitation,
  MyErrorReport,
  Topic,
  ErrorReportDetail,
  ErrorReportItem,
  ReportStatus,
  RateResult,
  RefreshTokenData,
  RelationshipStats,
  ReportBody,
  ReviewQuestion,
  SavedAndTrending,
  SearchResponse,
  SearchType,
  SessionQuestions,
  SessionReview,
  ShopResponse,
  Subject,
  Submission,
  SubmissionDetail,
  UpdateQuestion,
  VideoPostItem,
} from './types'

// ---- Auth ----
export interface LoginBody {
  email: string
  password: string
  device_id: string
  platform: 'WEB'
  device_name?: string
  app_version?: string
}
export type LoginData = AuthUser & { access_token: string; refresh_token: string | null }
export const authApi = {
  login: (body: LoginBody) => post<LoginData>('/auth/login', body),
  logout: (refresh_token: string | null, device_id: string) =>
    post<null>('/auth/logout', { refresh_token, device_id }),
  refresh: (refresh_token: string) => post<RefreshTokenData>('/auth/refresh', { refresh_token }),
  changePassword: (old_password: string, new_password: string) =>
    post<null>('/auth/change-password', { old_password, new_password }),
  requestEmailCode: () => post<null>('/auth/email-verification/request'),
  confirmEmail: (verify_code: string) => post<null>('/auth/email-verification/confirm', { verify_code }),
}

// ---- Users ----
export const userApi = {
  me: () => get<Profile>('/users/me'),
  byId: (id: number | string) => get<Profile>(`/users/${id}`),
  updateMe: (body: Partial<Pick<Profile, 'full_name' | 'bio' | 'avatar_url' | 'cover_url'>>) =>
    put<Profile>('/users/me', body),
  // Danh sách phiên đề xuất của một user (người khác chỉ thấy phiên RESOLVED)
  sessions: (user_id: number | string, after?: number | string | null, limit = 10, status?: string) =>
    get<{ contents: Submission[]; pagination: Pagination }>(`/users/${user_id}/sessions`, { after, limit, status }),
  // GET /users/{userId}/questions — danh sách câu hỏi đã đề xuất của user
  questions: (user_id: number | string, after?: string | null, limit = 10) =>
    get<CursorPage<PracticeQuestion>>(`/users/${user_id}/questions`, { after, limit }),
  // DELETE /users/me — xoá tài khoản vĩnh viễn
  deleteMe: () => del<null>('/users/me'),
  // Lịch xoá tài khoản: scheduled_for = null nghĩa là không có yêu cầu xoá nào
  deletion: () => get<{ scheduled_for: string | null; can_cancel: boolean }>('/users/me/deletion'),
  cancelDeletion: () => del<null>('/users/me/deletion'),
  // POST /users/me/hidden-chat-pin — cài đặt/đổi mã PIN kho chat ẩn
  setHiddenChatPin: (pin: string, old_pin?: string) =>
    post<null>('/users/me/hidden-chat-pin', { pin, old_pin }),
}

// ---- Posts ----
export const postApi = {
  create: (body: { content: string; media_urls?: unknown[]; visibility: 'PUBLIC'; post_type: 'SOCIAL_POST' }) =>
    post<Post>('/posts', body),
  byId: (id: number | string) => get<Post>(`/posts/${id}`),
  // visibility BẮT BUỘC theo probe live (thiếu -> 400 'Thiếu trường visibility') — luôn gửi kèm, lấy nguyên giá trị hiện tại của bài
  update: (id: number | string, body: { content?: string; media_urls?: unknown[]; visibility: string }) =>
    put<Post>(`/posts/${id}`, body),
  remove: (id: number | string) => del<{ post_id: number }>(`/posts/${id}`),
  mine: (after?: string | null, limit = 10) => get<CursorPage<Post>>('/posts/me', { after, limit }),
  ofUser: (userId: number | string, after?: string | null, limit = 10) =>
    get<CursorPage<Post>>(`/users/${userId}/posts`, { after, limit }),
  // Ghi chú chuyên môn của GV trên bài viết (PUT /posts/{id}/lecturer-notes)
  lecturerNotes: (post_id: number | string, content: string) =>
    put<null>(`/posts/${post_id}/lecturer-notes`, { content }),
}

// ---- Feed ----
export const feedApi = {
  list: (after?: string | null, limit = 10) =>
    get<CursorPage<FeedItem>>('/activity-feeds', { after, limit }),
  newCount: (since: number) => get<{ new_count: number }>('/activity-feeds/new-count', { since }),
}

// ---- Video posts (video bài giảng, GET /video-posts, limit tối đa 3) ----
export const videoApi = {
  list: (subject_id?: number, after?: string | number | null, limit = 3) =>
    get<CursorPage<VideoPostItem>>('/video-posts', { subject_id, after, limit }),
}

// ---- Comments / React ----
export const commentApi = {
  // parent_comment_id: truyền khi cần lấy danh sách reply của 1 comment (backend embed tối đa 3, phần còn lại fetch qua param này)
  list: (target_type: 'POST' | 'SESSION' | 'QUESTION', target_id: number, after?: string | null, limit = 20, parent_comment_id?: number) =>
    get<CursorPage<Comment>>('/comments', { target_type, target_id, after, limit, parent_comment_id }),
  // media_url SỐ ÍT theo spec CreateCommentRequest — backend bỏ qua field media_urls (số nhiều)
  create: (body: {
    target_type: 'POST' | 'SESSION' | 'QUESTION'
    target_id: number
    content: string
    parent_comment_id?: number
    media_url?: string
  }) => post<Comment>('/comments', body),
  update: (comment_id: number, body: { content: string }) => put<Comment>(`/comments/${comment_id}`, body),
  remove: (comment_id: number) => del<null>(`/comments/${comment_id}`),
}
export const reactApi = {
  // POST /react là toggle: gửi reaction muốn đặt, gửi lại lần 2 để gỡ (backend tự xử lý)
  toggle: (target_type: 'POST' | 'SESSION' | 'QUESTION', target_id: number, reaction_type: 'LIKE' = 'LIKE') =>
    post<{ my_reaction: string | null; total_count: number; reaction_counts?: Record<string, number> }>('/react', { target_type, target_id, reaction_type }),
}

// ---- Question bank ----
export const sessionApi = {
  // Verified live 2026-12-26: endpoint mới là /sessions/my-enrolled-course-classes — trả danh sách
  // LỚP HỌC PHẦN sinh viên đã đăng ký (không phải môn thuần). Map về Subject-like (dedupe theo subject_id)
  // để UI chọn môn dùng lại được; course_class_id lấy qua gameApi.game1Classes như trước.
  enrolledSubjects: async (): Promise<Subject[]> => {
    const classes = await get<Array<Record<string, unknown>>>('/sessions/my-enrolled-course-classes')
    const arr = Array.isArray(classes) ? classes : []
    const seen = new Set<number>()
    const out: Subject[] = []
    for (const c of arr) {
      const id = Number(c.subject_id)
      if (!id || seen.has(id)) continue
      seen.add(id)
      out.push({
        subject_id: id,
        code: String(c.subject_code ?? c.code ?? ''),
        name: String(c.subject_name ?? c.name ?? ''),
      })
    }
    return out
  },
  propose: (body: { title: string; content?: string; subject_id: number; course_class_id?: number; questions: ProposeQuestion[] }) =>
    post<{ session_id: number; question_count: number; status: string }>(
      '/sessions/propose',
      body,
    ),
  // Phiên đã duyệt để luyện tập — verified live 2026-12-28
  practiceCatalog: (after?: string | number | null, limit = 20) =>
    get<{ contents: PracticeCatalogItem[]; pagination: Pagination }>('/sessions/practice-catalog', { after, limit }),
  // Backend trả key 'contents' (số nhiều — verified live) khác với các endpoint items thông thường
  mySubmissions: (after?: string | null, limit = 10) =>
    get<{ contents?: Submission[]; content?: Submission[]; items?: Submission[]; pagination: unknown }>('/sessions/my-submissions', { after, limit }),
}

// Lớp học phần sinh viên đã đăng ký — shape thô từ /sessions/my-enrolled-course-classes
export interface EnrolledClass {
  course_class_id: number
  class_code?: string
  subject_id: number
  subject_code?: string
  subject_name?: string
  lecturer_name?: string
  semester_name?: string
  [k: string]: unknown
}

export const enrolledApi = {
  // Verified live 2026-12-27: trả array LỚP HỌC PHẦN (có course_class_id) — nguồn đúng
  // để chọn lớp khi đề xuất câu hỏi; array rỗng với ai không đăng ký lớp nào (VD giảng viên)
  classes: () => get<EnrolledClass[]>('/sessions/my-enrolled-course-classes'),
}

export const subjectApi = {
  all: () => get<Subject[]>('/subjects'),
}

export const topicApi = {
  // Chủ đề đang dùng, cho mọi người đã đăng nhập
  list: (subject_id: number) => get<Topic[]>(`/subjects/${subject_id}/topics`),
  manage: (subject_id: number) => get<Topic[]>(`/lecturer/subjects/${subject_id}/topics`),
  create: (subject_id: number, name: string) => post<Topic>(`/lecturer/subjects/${subject_id}/topics`, { name }),
  update: (subject_id: number, t: Topic) =>
    put<Topic>(`/lecturer/subjects/${subject_id}/topics/${t.id}`, { name: t.name, active: t.active, version: t.version }),
}

// ---- Search ----
export const searchApi = {
  run: (query: string, type: SearchType = 'ALL', after?: string | number | null, limit = 10) =>
    get<SearchResponse>('/search', { query, type: type === 'ALL' ? undefined : type, after, limit }),
  saved: () => get<SavedAndTrending>('/search/saved'),
  save: (query_text: string) => post<null>('/search/saved', { query: query_text.slice(0, 200) }),
  removeSaved: (id: number) => del<null>(`/search/saved/${id}`),
}

// ---- Friendships ----
export const friendApi = {
  list: (after?: string | number | null, limit = 20) => get<FriendsPage>('/friendships', { after, limit }),
  request: (addressee_id: number) => post<null>('/friendships/request', { addressee_id }),
  accept: (requester_id: number) => post<null>('/friendships/accept', { requester_id }),
  decline: (requester_id: number) => post<null>('/friendships/decline', { requester_id }),
  unfriend: (friend_id: number) => del<null>(`/friendships/${friend_id}`),
  cancelRequest: (receiver_id: number) => del<null>(`/friendships/requests/sent/${receiver_id}`),
  received: (after?: string | number | null, limit = 20) =>
    get<FriendRequestsPage>('/friendships/requests/received', { after, limit }),
  sent: (after?: string | number | null, limit = 20) =>
    get<FriendRequestsPage>('/friendships/requests/sent', { after, limit }),
}

// ---- Follows ----
export const followApi = {
  follow: (target_user_id: number) =>
    post<{ following: boolean; new_followers_count: number }>(`/follows/${target_user_id}`),
  unfollow: (target_user_id: number) => del<null>(`/follows/${target_user_id}`),
  followers: (after?: string | number | null, limit = 20) =>
    get<CursorPage<FollowUser> & { total_followers: number }>('/follows/followers', { after, limit }),
  following: (after?: string | number | null, limit = 20) =>
    get<CursorPage<FollowUser> & { total_following: number }>('/follows/following', { after, limit }),
  stats: (user_id: number | string) => get<RelationshipStats>(`/users/${user_id}/relationship-stats`),
}

// ---- Blocks ----
export const blockApi = {
  list: (after?: string | number | null, limit = 20) =>
    get<CursorPage<BlockedUser> & { total_blocked: number }>('/blocks', { after, limit }),
  block: (target_user_id: number) => post<null>(`/blocks/${target_user_id}`),
  unblock: (target_user_id: number) => del<null>(`/blocks/${target_user_id}`),
}

// ---- Report ----
export const reportApi = {
  create: (body: ReportBody) => post<{ report_id: number; status: string }>('/report', body),
  uploadEvidence: async (file: File) => {
    const form = new FormData()
    form.append('file', file)
    const res = await api.post<{ data: { key: string } }>('/report/evidence', form, { headers: { 'Content-Type': 'multipart/form-data' } })
    return res.data.data.key
  },
}

// ---- Notifications ----
export const notiApi = {
  list: (after?: string | number | null, limit = 15) => get<NotificationList>('/notifications', { after, limit }),
  read: (id: number) => post<null>(`/notifications/${id}/read`),
  readAll: () => post<null>('/notifications/read-all'),
}

// ---- Conversations / Messages ----
export const convApi = {
  list: (after?: string | number | null, limit = 20) => get<ConversationList>('/conversations', { after, limit }),
  createDirect: (target_user_id: number) => post<Conversation>('/conversations/direct', { target_user_id }),
  createGroup: (name: string, member_ids: number[]) =>
    post<Conversation>('/conversations/group', { name, member_ids }),
  groupCandidates: (p: { conversation_id?: number; search?: string; limit?: number }) =>
    get<CursorPage<GroupCandidate>>('/conversations/group/candidates', p),
  groupInvitations: () => get<CursorPage<GroupInvitation>>('/conversations/group/invitations'),
  // Trả về conversation_id của nhóm vừa vào
  acceptInvitation: (id: number) => post<number>(`/conversations/group/invitations/${id}/accept`),
  declineInvitation: (id: number) => del<null>(`/conversations/group/invitations/${id}`),
  presence: (ids: number[]) =>
    get<{ conversation_id: number; active: boolean }[]>('/conversations/presence', { conversation_ids: ids.join(',') }),
  // Kho trò chuyện ẩn (hidden chats) + PIN
  hidden: () => get<ConversationList>('/conversations/hidden'),
  unlock: (pin: string) => post<null>('/conversations/hidden/unlock', { pin }),
  lock: () => post<null>('/conversations/hidden/lock'),
  hide: (conversation_id: number | string) => patch<null>(`/conversations/${conversation_id}/hide`, {}),
  unhide: (conversation_id: number | string) => patch<null>(`/conversations/${conversation_id}/unhide`, {}),
  updateConv: (conversation_id: number | string, body: { name?: string; avatar_url?: string }) =>
    put<Conversation>(`/conversations/${conversation_id}`, body),
  leave: (conversation_id: number | string) => post<null>(`/conversations/${conversation_id}/leave`, {}),
  // openapi: data là mảng trần; có bản backend trả {items} — chuẩn hoá về {items}
  members: async (conversation_id: number | string, after?: string | number | null, limit = 50) => {
    const d = await get<ConvMembersPage | ConvMember[]>(`/conversations/${conversation_id}/members`, { after, limit })
    return (Array.isArray(d) ? { items: d } : d) as ConvMembersPage
  },
  // Verified live: backend tu choi camelCase userIds (HTTP 400) — phai gui snake_case user_ids
  addMembers: (conversation_id: number | string, userIds: number[]) =>
    post<null>(`/conversations/${conversation_id}/members`, { user_ids: userIds }),
  removeMember: (conversation_id: number | string, user_id: number) =>
    del<null>(`/conversations/${conversation_id}/members/${user_id}`),
  setMemberRole: (conversation_id: number | string, user_id: number, role: 'CHIEF' | 'VILLAGE_ELDER' | 'VILLAGER') =>
    put<null>(`/conversations/${conversation_id}/members/${user_id}/role`, { role }),
  messages: (conversation_id: number | string, after?: string | number | null, limit = 30) =>
    get<MessageList>(`/conversations/${conversation_id}/messages`, { after, limit }),
  deleteMessage: (message_id: number, scope: 'ME' | 'EVERYONE') =>
    del<null>(`/messages/${message_id}`, { scope }),
}

// ---- Media upload (presign -> PUT R2 -> verify, fallback /medias/upload) ----
export const mediaApi = {
  presign: (files: PresignFile[]) =>
    post<{ presigned_urls: PresignedUrl[] }>('/medias/presign', { files }),
  verify: (urls: string[]) => post<{ missing_urls: string[] }>('/medias/verify', { urls }),
  uploadDirect: async (file: File, purpose: MediaPurpose): Promise<MediaUploadResult> => {
    const form = new FormData()
    form.append('file', file)
    const res = await api.post<{ code: string; message: string; data: MediaUploadResult }>(
      '/medias/upload',
      form,
      { params: { purpose }, headers: { 'Content-Type': 'multipart/form-data' } },
    )
    return res.data.data
  },
}

// ---- Practice & question interaction ----
export const practiceApi = {
  questions: (session_id: number | string) => get<SessionQuestions>(`/sessions/${session_id}/questions`),
  answer: (question_id: number, selected_options: string[], question_updated_at?: string) =>
    post<AnswerResult>(`/questions/${question_id}/answer`, { selected_options, question_updated_at }),
  // Body chỉ nhận {rating: 0-4, comment?} — báo lỗi câu hỏi = rating 0 + mô tả (Game 5)
  rate: (question_id: number, rating: number, comment?: string) =>
    post<RateResult>(`/questions/${question_id}/rate`, { rating, comment }),
  report: (question_id: number, description: string) => put<null>(`/questions/${question_id}/report`, { description }),
  statistics: (question_id: number) => get<QuestionStats>(`/questions/${question_id}/statistics`),
  ratings: (question_id: number, after?: string | number | null, limit = 10) =>
    get<QuestionRatings>(`/questions/${question_id}/ratings`, { after, limit }),
  reactQuestion: (question_id: number, reaction_type: 'LIKE' = 'LIKE') =>
    post<{ my_reaction: string | null; total_count: number }>('/react', {
      target_type: 'QUESTION',
      target_id: question_id,
      reaction_type,
    }),
}

// ---- Submission detail (student) ----
export const submissionApi = {
  detail: (session_id: number | string) => get<SubmissionDetail>(`/sessions/my-submissions/${session_id}`),
  // questions[] = thay thế toàn bộ danh sách (question_id có sẵn = sửa, không có = thêm mới; min 3)
  update: (
    session_id: number | string,
    body: { title?: string; content?: string; source_url?: string; subject_id?: number; questions?: UpdateQuestion[] },
  ) => put<null>(`/sessions/my-submissions/${session_id}`, body),
  remove: (session_id: number | string) => del<null>(`/sessions/my-submissions/${session_id}`),
}

// ---- Lecturer: review / exams / classes ----
// API mới (verified live 2026-12, hieudv.id.vn): các endpoint review chuyển sang prefix /lecturer.
// Body request vẫn snake_case (lỗi validation báo tên field camelCase chỉ là tên property Java trong DTO).
export const reviewApi = {
  // Verified live 2026-12-26 (openapi.json): hàng đợi review là /lecturer/sessions/reviewable.
  // Spec chỉ công nhận params after/before/limit/course_class_id/sort_by/q — subject_id giữ lại
  // (backend bỏ qua query lạ thì vẫn OK); nếu live test thấy 400 sẽ phải bỏ + lọc client-side.
  pending: (after?: string | number | null, limit = 10, subject_id?: number, sort_by?: string) =>
    get<CursorPage<PendingSession>>('/lecturer/sessions/reviewable', { after, limit, subject_id, sort_by }),
  detail: (session_id: number | string) => get<SessionReview>(`/lecturer/sessions/${session_id}`),
  approve: (question_ids: number[]) => post<null>('/lecturer/sessions/approve', { question_ids }),
  reject: (question_ids: number[], reason: string) =>
    post<null>('/lecturer/sessions/reject', { question_ids, reason }),
  completeReview: (session_id: number | string) => post<null>(`/lecturer/sessions/${session_id}/complete-review`),
  // PUT /lecturer/questions/{id} — xác nhận tồn tại ở API mới (GV sửa trực tiếp câu hỏi)
  editQuestion: (question_id: number, body: Partial<PracticeQuestion> & { difficulty?: Difficulty }) =>
    put<null>(`/lecturer/questions/${question_id}`, body),
  duplicateMatches: (session_id: number, question_id: number) =>
    get<DuplicateMatch[]>(`/lecturer/sessions/${session_id}/questions/${question_id}/duplicate-matches`),
  resolveDuplicate: (session_id: number, question_id: number, match_id: number, action: 'WITHDRAW' | 'REQUEST_REVIEW', reason: string) =>
    post<null>(`/lecturer/sessions/${session_id}/questions/${question_id}/duplicate-matches/${match_id}/resolve`, { action, reason }),
  retryDuplicateCheck: (question_id: number) => post<null>(`/lecturer/questions/${question_id}/retry-duplicate-check`),
  // AI gợi ý sửa câu hỏi: prompt bắt buộc; bản gợi ý nằm trong suggested_question
  aiRefine: (question_id: number, prompt: string) =>
    post<AiRefineResult>(`/questions/${question_id}/ai-refine`, { prompt }),
  aiApply: (question_id: number, edit_log_id: number, audit_acknowledged: boolean) =>
    post<null>(`/questions/${question_id}/ai-apply`, { edit_log_id, approve: true, audit_acknowledged }),
}

export const classApi = {
  myClasses: () => get<CourseClass[]>('/lecturer/course-classes/my-classes'),
  // Quản lý lớp học phần (GV)
  all: (after?: string | number | null, limit = 50) =>
    get<{ items: CourseClass[]; pagination?: Pagination } | CourseClass[]>('/lecturer/course-classes', { after, limit }),
  detail: (course_class_id: number | string) => get<CourseClass>(`/lecturer/course-classes/${course_class_id}`),
  students: (course_class_id: number | string, after?: string | number | null, limit = 50) =>
    get<{ items: ClassStudent[]; pagination?: Pagination } | ClassStudent[]>(
      `/lecturer/course-classes/${course_class_id}/students`,
      { after, limit },
    ),
  assignStudents: (course_class_id: number | string, body: { student_codes?: string[]; student_user_ids?: number[] }) =>
    post<{ total_enrolled: number; already_enrolled_count: number; not_found_count: number; not_found_codes: string[] }>(`/lecturer/course-classes/${course_class_id}/students`, body),
  lecturers: () => get<LecturerInfo[] | { items: LecturerInfo[] }>('/lecturer/course-classes/lecturers'),
}

export const examApi = {
  bankSummary: (subject_id: number) => get<BankSummary>(`/lecturer/exams/question-bank/${subject_id}/summary`),
  // Verified live 2026-12-26: toàn bộ endpoint exam chuyển sang prefix /lecturer/exams
  // (path cũ /exams/* trả 404). Response shape không đổi.
  myExams: (after?: string | number | null, limit = 10, subject_id?: number) =>
    get<CursorPage<ExamItem>>('/lecturer/exams/my-exams', { after, limit, subject_id }),
  // GET /lecturer/exams/{examId} — chi tiết đề thi (câu hỏi + đáp án nếu include_answer_key)
  detail: (exam_id: number | string) => get<ExamDetail>(`/lecturer/exams/${exam_id}`),
  generate: (body: {
    subject_id: number
    title?: string
    question_count?: number
    difficulty_distribution?: Record<string, number>
    topic_weights?: Record<string, number>
    shuffle_options?: boolean
    include_answer_key?: boolean
    class_ids: number[]
  }) => post<{ exam_id: number }>('/lecturer/exams/generate', body),
  export: (exam_id: number, format: 'PDF' | 'EXCEL', include_answer_key = true) =>
    get<ExamExport>(`/lecturer/exams/${exam_id}/export`, { format, include_answer_key }),
  // Verified live: subject_id BẮT BUỘC — thiếu sẽ 500; có subject_id trả {download_url, file_size_mb, questions_count, expires_at}
  exportBank: (subject_id: number) => get<ExamExport>('/lecturer/questions/export', { subject_id }),
}

// ---- Games / gamification ----
export const gameApi = {
  checkInStatus: () => get<CheckInStatus>('/games/check-in'),
  checkIn: () => post<CheckInResult>('/games/check-in'),
  leaderboard: (period: 'SEMESTER' | 'SUBJECT' = 'SEMESTER', subject_id?: number, after?: string | number | null, limit = 20) =>
    get<Leaderboard>('/games/leaderboard', { period, subject_id, after, limit }),
  searchLeaderboard: (q: string, period: 'SEMESTER' | 'SUBJECT', subject_id?: number) =>
    get<Pick<Leaderboard, 'entries'>>('/games/leaderboard/search', { q, period, subject_id }),
  myErrorReports: (page = 0) => get<{ items: MyErrorReport[]; has_more: boolean }>('/games/error-reports/mine', { page }),
  myPredictions: (after?: string | number | null, limit = 20) =>
    get<{ contents: GamePrediction[]; pagination: unknown }>('/games/my-predictions', { after, limit }),
  // Lớp học phần user tham gia — dùng lấy course_class_id cho propose (my-enrolled-subjects backend 404)
  game1Classes: () => get<GameClassInfo[]>('/games/prediction/game-1/classes'),
  // Đặt dự đoán minigame (verified prod: body snake_case)
  predictParticipants: (course_class_id: number, predicted_count: number) =>
    post<GamePrediction>('/games/prediction/participants', { course_class_id, predicted_count }),
  predictApprovedQuestions: (session_id: number, predicted_llm_count: number, predicted_human_count: number) =>
    post<GamePrediction>('/games/prediction/approved-questions', { session_id, predicted_llm_count, predicted_human_count }),
  predictBankSize: (subject_id: number, predicted_bank_size: number) =>
    post<GamePrediction>('/games/prediction/bank-size', { subject_id, predicted_bank_size }),
  // Game 6: phiên đang mở (thứ 7) + nộp dự đoán câu AI
  // Game 5: phiếu báo lỗi câu hỏi (chỉ giảng viên)
  errorReports: (status: ReportStatus, page = 0) =>
    get<{ items: ErrorReportItem[]; has_more: boolean }>('/games/error-reports', { status, page }),
  errorReport: (question_id: number) => get<ErrorReportDetail>(`/games/error-reports/${question_id}`),
  errorReportCounts: () => get<{ pending: number; confirmed: number; rejected: number }>('/games/error-reports/counts'),
  reviewErrorReport: (question_id: number, report_key: string, confirmed: boolean, notes?: string) =>
    post<string>(`/games/error-reports/${question_id}/review`, { report_key, confirmed, notes }),
  game6Active: () => get<Game6Session>('/games/prediction/active-session'),
  game6Submit: (minigame_session_id: number, selected_llm_question_ids: number[]) =>
    post<GamePrediction>('/games/prediction/submit', { minigame_session_id, selected_llm_question_ids }),
}

export const badgeApi = {
  // GET /badges — danh mục tất cả huy hiệu đang hoạt động
  all: () => get<BadgeCatalog[]>('/badges'),
  detail: (badge_id: number) => get<BadgeCatalog>(`/badges/${badge_id}`),
  me: () => get<MyBadge[]>('/badges/me'),
  ofUser: (user_id: number | string) => get<MyBadge[]>(`/badges/users/${user_id}`),
}

// ---- Cosmetics (cửa hàng vật phẩm trang trí) ----
export const cosmeticApi = {
  shop: (opts?: { type?: string; sort_by?: string; after?: number | null; limit?: number }) =>
    get<ShopResponse>('/cosmetics/shop', opts ?? {}),
  inventory: (after?: number | null, limit = 20) =>
    get<InventoryResponse>('/cosmetics/my-inventory', { after, limit }),
  buy: (cosmetic_id: number) => post<null>(`/cosmetics/${cosmetic_id}/buy`, {}),
  equip: (cosmetic_id: number) => put<null>('/cosmetics/equip', { cosmetic_id }),
  unequip: (cosmetic_id: number) => put<null>('/cosmetics/unequip', { cosmetic_id }),
}

// ---- Devices / Push settings ----
export const deviceApi = {
  list: () => get<{ devices: Device[] }>('/devices'),
  logoutDevice: (user_device_id: number) => post<null>(`/devices/${user_device_id}/logout`),
  remove: (user_device_id: number) => del<null>(`/devices/${user_device_id}`),
}

export const pushApi = {
  get: () => get<PushSettings>('/settings/push'),
  update: (body: PushSettings) => put<PushSettings>('/settings/push', body),
}

// ---- Quản trị (chỉ ADMIN) ----
// Mã thiết bị dùng khi tạo/xác thực tài khoản hộ người khác — tách khỏi mã của máy quản trị viên
// để không gắn phiên của tài khoản mới vào thiết bị đang đăng nhập
function provisioningDeviceId() {
  const key = 'sqb-admin-provisioning-device'
  let id = localStorage.getItem(key)
  if (!id) {
    id = `web-${crypto.randomUUID()}`
    localStorage.setItem(key, id)
  }
  return id
}

export const adminAccountApi = {
  register: (body: { email: string; password: string; role: NewUserRole }) =>
    post<null>('/auth/admin/register', { ...body, device_id: provisioningDeviceId(), timezone: 'Asia/Ho_Chi_Minh' }),
  // Response chứa token của tài khoản vừa kích hoạt — cố ý không trả ra ngoài để không ai lưu nhầm
  verify: async (email: string, verify_code: string): Promise<void> => {
    await postWithoutCookies<unknown>('/auth/admin/verify', { email, verify_code, device_id: provisioningDeviceId() })
  },
  resendVerify: (email: string) => post<null>('/auth/admin/resend-verify', { email }),
  resetPassword: (email: string) => postOnce<IssuedCredential>('/auth/admin/reset-password', { email }),
  bulkImport: (users: BulkUser[]) => postOnce<BulkImportResult>('/auth/admin/bulk-import', { users }),
}

export const adminSemesterApi = {
  list: () => get<Semester[]>('/admin/semesters'),
  create: (body: { name: string; start_date?: string }) => post<Semester>('/admin/semesters', body),
  setStartDate: (id: number, start_date: string) => put<Semester>(`/admin/semesters/${id}/start-date`, { start_date }),
  activate: (id: number) => put<Semester>(`/admin/semesters/${id}/activate`),
  // "deactive-all" là đúng chính tả của backend
  deactivateAll: () => put<string>('/admin/semesters/deactive-all'),
  finalize: () => postOnce<string>('/admin/semesters/finalize-semester'),
  remove: (id: number) => del<string>(`/admin/semesters/${id}`),
  rebuildLeaderboard: (body: { type: 'SEMESTER' | 'SUBJECT'; subject_id?: number }) =>
    postOnce<null>('/admin/leaderboards/rebuild', body),
}

export const adminClassApi = {
  createSubject: (body: { name: string; code: string }) => post<Subject>('/admin/subjects', body),
  importExcel: (file: File, lecturer_id?: number) => {
    const form = new FormData()
    form.append('file', file)
    return postOnce<ClassImportResult>('/admin/course-classes/import-excel', form, {
      params: { lecturer_id },
      headers: { 'Content-Type': 'multipart/form-data' },
    })
  },
}

export const adminBadgeApi = {
  list: () => get<AdminBadge[]>('/admin/badges'),
  create: (body: BadgeBody) => post<AdminBadge>('/admin/badges', body),
  update: (id: number, body: Partial<BadgeBody> & { active?: boolean }) => put<AdminBadge>(`/admin/badges/${id}`, body),
  disable: (id: number) => del<null>(`/admin/badges/${id}`),
  accounts: (id: number, holders: boolean, query: string, after?: string | number | null) =>
    get<CursorPage<BadgeAccount>>(`/admin/badges/${id}/accounts`, { holders, query, after }),
  grant: (id: number, user_ids: number[], reason?: string) => post<null>(`/admin/badges/${id}/grant`, { user_ids, reason }),
  revoke: (id: number, user_ids: number[]) => post<null>(`/admin/badges/${id}/revoke`, { user_ids }),
}

export const adminReportApi = {
  list: (p: { status: string; target_type?: string; violation_type?: string; after?: string | number | null; limit?: number }) =>
    get<CursorPage<AdminReport>>('/admin/reports', p),
  detail: (id: number | string) => get<AdminReportDetail>(`/admin/reports/${id}`),
  related: (id: number | string, after?: string | number | null) =>
    get<CursorPage<AdminReport>>(`/admin/reports/${id}/related`, { after, limit: 20 }),
  // URL có chữ ký, hết hạn sau 120 giây — mỗi lần xem phải gọi lại
  evidence: (id: number | string) => get<{ url: string }>(`/admin/reports/${id}/evidence`),
  resolve: (id: number | string, body: { version: number; action: ModerationAction; reason: string; suspension_days?: number }) =>
    post<AdminReportDetail>(`/admin/reports/${id}/resolve`, body),
  // id là mã biện pháp kiểm duyệt (active_action_id), không phải mã báo cáo
  reverse: (action_id: number, reason: string) =>
    post<AdminReportDetail>(`/admin/moderation-actions/${action_id}/reverse`, { reason }),
}

// Re-exports for convenient page imports
export type { ChatMessage, FriendItem }
