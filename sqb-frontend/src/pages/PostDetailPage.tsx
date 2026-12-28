import { useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { postApi } from '@/api/endpoints'
import PostCard from '@/components/PostCard'
import PostComments from '@/components/PostComments'
import { ErrorBox, Spinner } from '@/components/ui'

export default function PostDetailPage() {
  const { id = '' } = useParams()
  const postId = Number(id)
  const post = useQuery({ queryKey: ['post', postId], queryFn: () => postApi.byId(postId) })

  if (post.isPending) return <Spinner />
  if (post.isError) return <ErrorBox error={post.error} onRetry={() => post.refetch()} />

  return (
    <>
      <PostCard post={post.data} />
      <PostComments postId={postId} />
      <h1 className="sr-only">Bài viết của {post.data.author?.full_name ?? 'người dùng'}</h1>
    </>
  )
}