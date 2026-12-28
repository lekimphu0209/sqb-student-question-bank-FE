export interface Pagination {
  before: string | null
  after: string | null
  has_prev: boolean
  has_next: boolean
}

export interface Author {
  user_id: number
  full_name: string
  avatar_url: string
  frame_url: string
}

export interface MediaItem {
  key: string
  url: string
  type: 'IMAGE' | 'VIDEO' | 'DOCUMENT'
  width?: number
  height?: number
  size?: number
  duration?: number
  name?: string
  thumbnail_url?: string
}

export interface Post {
  post_id: number
  content: string
  media_urls: MediaItem[]
  author: Author
  react_count: number
  comment_count: number
  reacted_by_me: boolean
  is_edited?: boolean
  created_at: string
  post_type?: string
  subject_name?: string
  // verified live 2026-12 — các field mới của API mới
  my_reaction?: string | null
  visibility?: string
  updated_at?: string
  lecturer_note?: string | null
  can_edit_lecturer_note?: boolean
  lecturer_note_added_at?: string | null
  noted_lecturer?: Author | null
  subject_id?: number
  subject_code?: string
  session_id?: number
}

export interface FeedItem {
  target_type: string
  target_id: number
  actor: Author
  action_type: string
  content: Record<string, unknown>
  created_at: string
  weight?: number
}

export interface CursorPage<T> {
  items: T[]
  pagination: Pagination
}

export interface Comment {
  comment_id: number
  parent_comment_id: number | null
  content: string | null
  media_url: string | null
  author: Author | null
  created_at: string
  hidden: boolean
  deleted?: boolean
  // Backend embed tối đa 3 reply đầu; reply_count là tổng thật, has_more_replies=true nghĩa là còn reply chưa trả về
  reply_count?: number
  has_more_replies?: boolean
  replies: Comment[] | null
}

export interface Profile {
  user_id: number
  email?: string
  full_name: string
  avatar_url: string
  cover_url: string
  frame_url: string
  bio: string
  school_faculty: string
  major: string
  student_lecturer_code: string
  role: string
  verified?: boolean
  total_proposed_questions: number
  gamification_points: number
  badges_count: number
  friends_count: number
  followers_count: number
  following_count: number
  created_at: string
}

export interface Subject {
  subject_id: number
  code: string
  name: string
}

export interface QuestionOption {
  key: string
  text: string
  is_correct: boolean
  media_id?: number | null
  media_url?: string | null
}

export interface Topic {
  id: number
  name: string
  active: boolean
  version?: number
}

export interface GroupCandidate {
  user_id: number
  full_name: string
  avatar_url: string
  frame_url?: string | null
  friend: boolean
  following: boolean
  follower: boolean
}

export interface GroupInvitation {
  invitation_id: number
  group_name: string
  group_avatar_url: string
  inviter_name: string
  expires_at: string
}

export interface MyErrorReport {
  question_id: number
  session_id: number
  subject_name: string
  content: string
  description: string
  submitted_at: string
  reviewed: boolean
}

export interface DuplicateMatch {
  question_id: number
  content: string
  options: QuestionOption[]
  explanation: string
  bank_action?: 'WITHDRAW' | 'REQUEST_REVIEW' | null
  review_requested: boolean
  withdrawn: boolean
}

interface BankCounts {
  easy_count: number
  medium_count: number
  hard_count: number
  unclassified_count: number
}
export interface BankSummary {
  total_questions: number
  statistic: BankCounts
  topics: { topic_id: number | null; topic_name: string | null; total_questions: number; statistic: BankCounts }[]
}

export interface ProposeQuestion {
  content: string
  topic_id?: number
  difficulty?: Difficulty
  options: QuestionOption[]
  explanation?: string
  llm_generated: boolean
  confidence?: number
}

// Câu hỏi trong body PUT /sessions/my-submissions/{id}
// question_id có sẵn = sửa câu cũ; bỏ trống = thêm câu mới. Backend thay thế toàn bộ danh sách (min 3).
export interface UpdateQuestion {
  question_id?: number
  content: string
  media_urls?: string[]
  options: QuestionOption[]
  explanation?: string
  source?: 'LLM' | 'HOMO_SAPIENS'
  confidence?: number
}

export interface Submission {
  session_id: number
  subject_id: number
  subject_name: string
  question_counts?: number
  questions_count?: number
  status?: string
  created_at: string
  react_count?: number
  comment_count?: number
}

// ---- Auth refresh ----
export interface RefreshTokenData {
  access_token: string
  refresh_token: string
}

// ---- Search ----
export type SearchType = 'ALL' | 'POST' | 'USER' | 'QUESTION' | 'SESSION' | 'SUBJECT'

export interface UserSearchResult {
  user_id: number
  full_name: string
  student_lecturer_code: string
  email: string
  bio: string
  avatar_url: string
  avatar_frame_url: string
  school_faculty: string
  major: string
  role: string
  total_proposed_questions: number
  badges_count: number
  followers_count: number
}

export interface PostSearchResult {
  post_id: number
  content: string
  author_id: number
  author_name: string
  author_avatar_url: string
  author_frame_url?: string | null
  post_type: string
  media_urls: MediaItem[]
  react_count: number
  comment_count: number
  created_at: string
}

export interface QuestionSearchResult {
  question_id: number
  session_id?: number
  question_code: string
  subject_id: number
  subject_name: string
  topic_name: string
  status: string
  difficulty: string
  content: string
  explanation: string
  image_urls: string[]
  avg_rating: number
  rating_count: number
  react_count: number
  comment_count: number
  created_at: string
}

export interface SessionSearchResult {
  session_id: number
  title: string
  content: string
  subject_id: number
  subject_name: string
  status: string
  question_count: number
  react_count: number
  comment_count: number
  created_at: string
}

export interface SearchResultItem {
  type: SearchType
  relevance_score: number
  post?: PostSearchResult
  user?: UserSearchResult
  question?: QuestionSearchResult
  session?: SessionSearchResult
  subject?: { subject_id: number; code: string; name: string }
}

export interface SearchResponse {
  items: SearchResultItem[]
  pagination: Pagination
  total_hits: number
}

export interface SavedSearch {
  saved_search_id: number
  query_text: string
  last_searched_at: string
}

export interface SavedAndTrending {
  saved_searches: SavedSearch[]
  trending_searches: string[]
}

// ---- Notifications ----
export interface NotificationItem {
  notification_id: number
  type: string
  title: string
  body: string
  icon_url: string
  read_at: string | null
  created_at: string
  target: { type: string; target_id: number; url: string }
  actor: Author
}

export interface NotificationList {
  items: NotificationItem[]
  pagination: Pagination
  unread_count: number
}

// ---- Chat ----
export interface LastMessage {
  message_id: number
  content: string
  message_type: ChatMessage['message_type']
  revoked?: boolean
  created_at: string
}

export interface Conversation {
  conversation_id: number
  type: 'DIRECT' | 'GROUP'
  display_name: string
  display_avatar_url: string
  member_count: number
  last_message: LastMessage | null
  unread_count: number
  hidden_at: string | null
  updated_at: string
  muted: boolean
}

export interface ConversationList {
  items: Conversation[]
  pagination: Pagination
  total_conversations: number
}

// Vai trò nhóm theo openapi: Tù trưởng / Già làng / Dân làng (ADMIN|MEMBER là giá trị cũ)
export type ConvRole = 'CHIEF' | 'VILLAGE_ELDER' | 'VILLAGER' | 'ADMIN' | 'MEMBER'

export interface ConvMember {
  user_id: number
  full_name: string
  avatar_url: string
  frame_url?: string | null
  role: ConvRole
  joined_at?: string
}

export interface ConvMembersPage {
  items: ConvMember[]
  pagination?: Pagination
}

export interface ReplyPreview {
  message_id: number
  sender_id: number
  sender_name: string
  content_preview: string
}

export interface ChatMessage {
  message_id: number
  sender_id: number | null // null với tin SYSTEM (verified live)
  sender_name: string
  avatar_url: string
  frame_url: string
  content: string
  message_type: 'TEXT' | 'IMAGE' | 'VIDEO' | 'GIF' | 'SYSTEM'
  media_urls: MediaItem[]
  reply_to_message: ReplyPreview | null
  created_at: string
  edited: boolean
  revoked: boolean
}

export interface MessageList {
  conversation_id: number
  conversation_type: 'DIRECT' | 'GROUP'
  messages: ChatMessage[]
  pagination: Pagination
}

// ---- Friendships / Follows / Blocks ----
export interface FriendItem {
  user_id: number
  full_name: string
  avatar_url: string
  frame_url: string
  friends_since: string
  mutual_friends_count: number
}

export interface FriendRequest {
  user: Author
  status: 'NONE' | 'PENDING' | 'ACCEPTED' | 'DECLINED'
  created_at: string
  mutual_friends_count: number
}

export interface FriendsPage {
  items: FriendItem[]
  pagination: Pagination
  total_friends: number
}

export interface FriendRequestsPage {
  items: FriendRequest[]
  pagination: Pagination
  total_pending?: number
  total_sent?: number
}

export interface FollowUser {
  user_id: number
  full_name: string
  avatar_url: string
  frame_url: string
  role: string
  school_faculty: string
  code: string
  friend: boolean
}

export interface BlockedUser {
  user_id: number
  full_name: string
  avatar_url: string
  frame_url: string
  blocked_at: string
}

export interface RelationshipStats {
  user_id: number
  counts: { followers_count: number; following_count: number; friends_count: number }
  relationship_with_me: {
    friend_request_status: 'NONE' | 'PENDING' | 'ACCEPTED' | 'DECLINED'
    friend: boolean
    followed_by: boolean
    following: boolean
    blocked: boolean
  }
}

// ---- Media ----
export type MediaPurpose = 'AVATAR' | 'COVER' | 'QUESTION' | 'POST' | 'COMMENT' | 'CHAT' | 'DOCUMENT'

export interface PresignFile {
  file_name: string
  file_size: number
  content_type: string
  purpose: MediaPurpose
}

export interface PresignedUrl {
  object_key: string
  upload_url: string
  public_url: string
  expires_in_seconds: number
}

export interface MediaUploadResult {
  object_key: string
  url: string
  file_size: number
  content_type: string
  media_type: 'IMAGE' | 'VIDEO' | 'DOCUMENT'
}

// ---- Practice / Question interaction ----
export interface PracticeOption {
  key: string
  text: string
  media_id?: number | null
  media_url?: string
  is_correct?: boolean
}

export interface PracticeQuestion {
  question_id: number
  question_code: string
  content: string
  image_urls: string[]
  options: PracticeOption[]
  source: 'LLM' | 'HOMO_SAPIENS'
  created_at: string
  updated_at: string
  my_interaction: {
    answered: boolean
    rated: boolean
    my_reaction?: string | null
    my_rating?: number | null
    can_report?: boolean
    reported?: boolean
  }
  hidden_fields: { correct_answer?: string; explanation?: string } | null
  react_count: number
  comment_count: number
  rating_count: number
  // verified live 2026-12: cờ câu hỏi bị báo lỗi đã xác nhận (Game 5)
  confirmed_error?: boolean
}

export interface SessionQuestions {
  session_id: number
  session_code: string
  title: string
  content: string
  subject_id: number
  subject_name: string
  subject_code: string
  total_questions: number
  questions: PracticeQuestion[]
}

export interface AnswerResult {
  is_correct: boolean
  correct_answer: string
  explanation: string
}

export interface RateResult {
  new_avg_rating: number
  new_rating_count: number
}

export interface QuestionStats {
  total_answer: number
  correct_rate: number
  option_distribution: Record<string, number>
  rating_summary: { avg_rating: number; total_ratings: number; distribution: Record<string, number> }
}

export interface SubmissionQuestion {
  question_id: number
  content: string
  image_urls: string[]
  options: PracticeOption[]
  explanation: string
  source: 'LLM' | 'HOMO_SAPIENS'
  confidence_score: number
  status?: 'PENDING' | 'APPROVED' | 'REJECTED'
  rejection_code?: string | null
  rejection_reason?: string | null
  comment_count: number
  react_count: number
  rating_count: number
}

export interface SubmissionDetail {
  session_id: number
  status?: 'PENDING' | 'REVIEWING' | 'RESOLVED'
  session_code: string
  title: string
  content: string
  subject_id: number
  subject_name: string
  subject_code: string
  comment_count: number
  react_count: number
  my_reaction?: string | null
  reviewed_by_lecturer: string
  reviewed_at: string
  created_at: string
  source_url?: string
  questions: SubmissionQuestion[]
}

// ---- Cosmetics (cửa hàng vật phẩm trang trí) ----
export type CosmeticType = 'AVATAR_FRAME' | 'CHAT_BUBBLE'
export type CosmeticRarity = 'COMMON' | 'RARE' | 'EPIC' | 'LEGENDARY'

export interface ShopItem {
  cosmetic_id: number
  name: string
  description: string
  type: CosmeticType
  rarity: CosmeticRarity
  asset_url: string
  price: number
  original_price?: number
  available_until?: string | null
  owned: boolean
}

export interface ShopResponse {
  user_points: number
  items: ShopItem[]
  pagination: Pagination
}

export interface EquippedItem {
  cosmetic_id: number
  name: string
  asset_url: string
}

export interface InventoryItem {
  cosmetic_id: number
  name: string
  description: string
  type: CosmeticType
  rarity: CosmeticRarity
  asset_url: string
  unlocked_at: string
  acquire_method: 'ACHIEVEMENT' | 'SHOP_PURCHASE' | 'EVENT' | 'SYSTEM_GIFT'
  available_until?: string | null
}

export interface InventoryResponse {
  summary: {
    total_unlocked: number
    by_rarity: Record<string, number>
    collection_completion_percent: number
  }
  currently_equipped: Record<string, EquippedItem>
  inventory: InventoryItem[]
  pagination: Pagination
}

// ---- Question ratings (đánh giá câu hỏi) ----
export interface RatingItem {
  user_id: number
  rating: number
  is_error: boolean
  comment?: string
  created_at: string
}

export interface QuestionRatings {
  items: RatingItem[]
  pagination: Pagination
}

// ---- Lecturer review ----
// Verified live 2026-12-26 (/lecturer/sessions/reviewable): co them field subject/class/semester
export interface PendingSession {
  session_id: number
  topic: string
  title: string
  content: string
  author: Author
  status: string
  created_at: string
  subject_id?: number
  subject_code?: string
  course_class_id?: number
  class_code?: string
  semester_id?: number
  semester_name?: string
}

export type Difficulty = 'UNCLASSIFIED' | 'EASY' | 'MEDIUM' | 'HARD'

export interface ReviewQuestion {
  question_id: number
  topic_name?: string | null
  can_retry_duplicate_check?: boolean
  quality_warning?: string | null
  difficulty?: Difficulty | null
  rejection_reason?: string | null
  content: string
  image_urls: string[]
  options: PracticeOption[]
  correct_answer: string
  explanation: string
  status: string
}

export interface SessionReview {
  subject_id?: number
  session_status?: 'PENDING' | 'REVIEWING' | 'RESOLVED'
  items: ReviewQuestion[]
  duplicate_warnings: { question_id: number; similar_question_id: number; similarity_score?: number }[]
}

// ---- Exams ----
export interface ExamItem {
  exam_id: number
  title: string
  subject_name: string
  question_count: number
  created_at: string
  statistic: { easy_count: number; medium_count: number; hard_count: number; unclassified_count: number }
  download_url: string
}

export interface ExamExport {
  download_url: string
  file_size_mb: number
  questions_count: number
  expires_at: string
}

// GET /lecturer/course-classes — verified live 2026-12 (API mới):
// trả thêm semester_id, active_semester, lecturer_id, created_at; response là array thuần (không phân trang)
export interface CourseClass {
  course_class_id: number
  class_code: string
  subject_id: number
  subject_code: string
  subject_name: string
  semester_id?: number
  semester_name: string
  active_semester?: boolean
  lecturer_id?: number
  lecturer_name: string
  total_students: number
  created_at?: string
}

// Sinh viên trong lớp học phần (GET /lecturer/course-classes/{id}/students)
// Verified live 2026-12: field mã SV là student_code (KHÔNG phải student_lecturer_code), không có avatar_url
export interface ClassStudent {
  user_id: number
  student_code: string
  full_name: string
  email?: string
  class_name?: string
  school_faculty?: string
  major?: string
  date_of_birth?: string
  enrolled_at?: string
  avatar_url?: string
}

// Giảng viên (GET /lecturer/course-classes/lecturers)
// Verified live 2026-12: id field là `id` (không phải user_id), khoa là school_faculty, không có avatar
export interface LecturerInfo {
  id: number
  user_id?: number
  student_lecturer_code: string
  full_name: string
  email?: string
  school_faculty?: string
  avatar_url?: string
}

// ---- Games / Gamification ----
export interface CheckInStatus {
  current_streak: number
  has_checked_in_today: boolean
  last_check_in_date: string
  today: string
}

export interface CheckInResult {
  coin_earned: number
  current_coin_balance: number
  current_streak: number
  check_in_date: string
  message: string
}

export interface LeaderboardEntry {
  rank: number
  user_id: number
  user_code: string
  full_name: string
  avatar_url: string
  frame_url: string
  total_points: number
  is_current_user: boolean
}

export interface Leaderboard {
  entries: LeaderboardEntry[]
  my_rank: {
    rank: number
    total_points: number
    top_percent: number
    total_participants: number
    full_name: string
    avatar_url: string
    frame_url: string
  } | null
  pagination: Pagination
}

// GET /games/prediction/game-1/classes — lớp học phần user đang tham gia (dùng lấy course_class_id)
export interface GameClassInfo {
  course_class_id: number
  class_code: string
  semester: string
  subject_id: number
  subject_name: string
  lecturer_name: string
  already_predicted?: boolean
  predicted_count?: number | null
}

export interface GamePrediction {
  prediction_id: number
  game_type: string
  target_type: string
  target_id: number
  prediction_data: Record<string, unknown>
  actual_data: Record<string, unknown> | null
  status: 'PENDING' | 'RESOLVED'
  is_correct: boolean | null
  created_at: string
  resolved_at: string | null
}

export interface MyBadge {
  badge_id: number
  name: string
  description: string
  badge_tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM'
  icon_url: string
  earned_at: string
}

// ---- Devices / Push / Report ----
export interface Device {
  user_device_id: number
  device_id: string
  device_name: string
  platform: string
  os_version: string
  app_version: string
  last_active_at: string
  is_active: boolean
  is_current_device: boolean
}

export interface QuietHours {
  enabled: boolean
  start_time: string
  end_time: string
}

export interface PushSettings {
  push_enabled: boolean
  // Bốn mục nhỏ của nhóm SOCIAL
  comments?: boolean
  replies?: boolean
  invitations?: boolean
  acceptances?: boolean
  categories: Record<string, { enabled: boolean; description: string }>
  quiet_hours: QuietHours
  sound_enabled: boolean
  vibration_enabled: boolean
}

export interface ReportBody {
  violation_type: 'HARASSMENT' | 'HATE_STATEMENT' | 'SPAM' | 'OTHER'
  description?: string
  evidence_urls?: string[]
  evidence_keys?: string[]
  target_type: 'POST' | 'COMMENT' | 'USER'
  target_id: number
}

// ---- Video posts (video bài giảng của giảng viên) ----
export interface VideoPostItem {
  post_id: number
  content: string
  visibility: 'PUBLIC' | 'ONLY_ME' | 'FRIENDS'
  react_count: number
  comment_count: number
  media_urls: MediaItem[]
  author: Author
  created_at: string
  updated_at?: string
  subject_id?: number
  subject_name?: string
  subject_code?: string
}

// ---- Badge catalog (GET /badges) — danh mục huy hiệu đang hoạt động ----
export interface BadgeCatalog {
  badge_id: number
  name: string
  description: string
  badge_tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'PLATINUM'
  icon_url?: string
  badge_trigger_event?: string
  holders_count?: number
  earned?: boolean
  // verified live 2026-12: các field bổ sung từ API mới
  criteria?: unknown
  total_earned_users?: number
  active?: boolean
  created_at?: string
}

// ---- Exam detail (GET /exams/{examId}) ----
export interface ExamQuestion {
  question_id: number
  order: number
  content: string
  image_urls?: string[]
  options: PracticeOption[]
  correct_answer?: string
  explanation?: string
  difficulty?: string
  source?: string
}
export interface ExamDetail {
  exam_id: number
  title: string
  subject_id: number
  subject_name?: string
  question_count: number
  include_answer_key: boolean
  created_at: string
  expires_at?: string | null
  questions: ExamQuestion[]
}

// ---- Game 6 active session (GET /games/prediction/active-session) ----
// Swagger 28/12/2026: phản hồi dùng session_id; minigame_session_id chỉ là tên trường khi nộp
export interface Game6Session {
  session_id?: number
  minigame_session_id?: number
  status?: string
  questions?: { question_id: number; content: string }[]
  expires_at?: string | null
}

// Phiếu báo lỗi câu hỏi (Game 5) — giảng viên xử lý
export type ReportStatus = 'PENDING' | 'CONFIRMED' | 'REJECTED'
export interface ErrorReportItem {
  question_id: number
  subject_name: string
  class_code: string
  content: string
  report_count: number
  last_activity: string
  confirmed_error: boolean
}
export interface ErrorReportDetail {
  question_id: number
  content: string
  options: PracticeOption[]
  explanation: string | null
  confirmed_error: boolean
  reports: {
    report_key: string
    description: string | null
    created_at: string
    status: ReportStatus
    review_note: string | null
    staff_request: boolean
  }[]
}

export interface AiRefineResult {
  edit_log_id: number
  suggested_question?: unknown
  hallucination_audit?: { is_hallucinated?: boolean; violations?: { detail?: string }[] } | null
}

export interface PracticeCatalogItem {
  session_id: number
  session_code: string
  title: string | null
  content: string | null
  subject_name: string
  subject_code: string
  question_counts: number
  created_at: string
  react_count: number
  my_reaction: string | null
  comment_count: number
}

// ---- Quản trị (chỉ ADMIN) ----
export interface Semester {
  semester_id: number
  name: string
  start_date: string | null
  active: boolean
  is_finalize: boolean
  created_at: string
}

// Mật khẩu tạm chỉ được backend trả về đúng một lần
export interface IssuedCredential {
  user_id: number
  email: string
  full_name: string | null
  student_lecturer_code: string | null
  temporary_password: string
}

export type NewUserRole = 'STUDENT' | 'LECTURER'

export interface BulkUser {
  email: string
  full_name: string
  role: NewUserRole
  student_lecturer_code?: string
  school_faculty?: string
  major?: string
  class_name?: string
  gender?: 'MALE' | 'FEMALE' | 'OTHER'
  date_of_birth?: string
  timezone?: string
}

export interface BulkImportResult {
  total_success: number
  total_failed: number
  errors: string[] | null
  credentials: IssuedCredential[] | null
}

export interface ClassImportResult {
  course_class_id: number
  class_code: string
  subject_code: string
  subject_name: string
  semester_name: string
  total_rows_in_file: number
  new_users_created: number
  existing_users_found: number
  new_enrollments: number
  already_enrolled_count: number
  credentials: IssuedCredential[] | null
}

export type BadgeTier = BadgeCatalog['badge_tier']
export type BadgeTrigger =
  | 'APPROVED_QUESTIONS'
  | 'PROPOSED_QUESTIONS'
  | 'REVIEWED_SESSIONS'
  | 'ACCEPTED_FRIENDS'
  | 'PUBLIC_POINTS'
  | 'STUDY_STREAK'
  | 'LEADERBOARD_RANK'
  | 'MANUAL_GRANT'
export type BadgeCriteria =
  | { type: 'COUNTER_THRESHOLD'; threshold: number; target_role?: 'ALL' | 'STUDENT' | 'LECTURER' | 'ADMIN' }
  | { type: 'STREAK'; streak_days: number }
  | { type: 'SUBJECT_MASTERY'; subject_id: number; subject_code?: string; approved_questions_count: number }
  | { type: 'LEADERBOARD_RANK'; target_rank: number; period: 'SUBJECT' | 'SEMESTER' }
  | { type: 'MANUAL_GRANT'; description?: string }

export interface AdminBadge {
  badge_id: number
  name: string
  description: string | null
  badge_tier: BadgeTier
  badge_trigger_event: BadgeTrigger
  icon_url: string | null
  criteria: BadgeCriteria | null
  total_earned_users: number
  active: boolean
  created_at: string
}

export interface BadgeBody {
  name: string
  description: string
  badge_tier: BadgeTier
  badge_trigger_event: BadgeTrigger
  icon_url?: string
  criteria: BadgeCriteria
}

export interface BadgeAccount {
  user_id: number
  full_name: string
  email: string
  role: 'ADMIN' | 'LECTURER' | 'STUDENT'
}

export type ViolationType = ReportBody['violation_type']
export type ModerationAction = 'DISMISS' | 'HIDE_CONTENT' | 'WARN_ACCOUNT' | 'SUSPEND_ACCOUNT'

export interface AdminReport {
  id: number
  target_type: 'POST' | 'COMMENT' | 'USER'
  target_id: number
  violation_type: ViolationType
  status: 'PENDING' | 'RESOLVED'
  outcome: 'DISMISSED' | 'TARGET_UNAVAILABLE' | 'ALREADY_MODERATED' | 'ACTION_TAKEN' | null
  created_at: string
  preview: string | null
  target_state: 'AVAILABLE' | 'HIDDEN' | 'SUSPENDED' | 'UNAVAILABLE'
  pending_count: number
}

export interface ReportSnapshot {
  author_id: number | null
  content: string | null
  updated_at: string | null
}

export interface AdminReportDetail {
  report: AdminReport
  version: number
  description: string | null
  reporter: { id: number; full_name: string } | null
  reviewer: { id: number; full_name: string } | null
  reviewed_at: string | null
  resolution_note: string | null
  snapshot: ReportSnapshot | null
  current: ReportSnapshot | null
  suspended_until: string | null
  active_action_id: number | null
  allowed_actions: ModerationAction[] | null
  history:
    | {
        id: number
        type: 'HIDE_CONTENT' | 'WARN_ACCOUNT' | 'SUSPEND_ACCOUNT' | 'RESTORE_CONTENT' | 'LIFT_SUSPENSION'
        reason: string | null
        created_at: string
        suspended_until: string | null
        reversed_action_id: number | null
        report_id: number | null
        admin: { id: number; full_name: string } | null
      }[]
    | null
  has_evidence: boolean
}
