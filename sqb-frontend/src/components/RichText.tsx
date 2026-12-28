import { Link } from 'react-router-dom'
import { internalPath } from '@/lib/gameInvite'

// Hiện chữ thường, riêng http(s) thành liên kết bấm được
export default function RichText({ text, linkClass = 'text-primary hover:underline' }: { text: string; linkClass?: string }) {
  return (
    <>
      {text.split(/(https?:\/\/[^\s<>"]+)/g).map((part, i) => {
        if (i % 2 === 0) return part
        const url = part.replace(/[.,;:!?)\]]+$/, '')
        const path = internalPath(url)
        return (
          <span key={i}>
            {path ? (
              <Link to={path} className={linkClass}>{url}</Link>
            ) : (
              <a href={url} target="_blank" rel="noopener noreferrer nofollow" className={linkClass}>{url}</a>
            )}
            {part.slice(url.length)}
          </span>
        )
      })}
    </>
  )
}
