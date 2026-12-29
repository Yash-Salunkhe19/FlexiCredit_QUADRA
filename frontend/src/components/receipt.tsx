import { ExternalLink } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { useReceipt } from '@/api/hooks'

/** An address for a file held in memory, given back when it is no longer shown. */
export function useFileUrl(file: Blob | null | undefined): string | undefined {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!file) return setUrl(undefined)
    const address = URL.createObjectURL(file)
    setUrl(address)
    return () => URL.revokeObjectURL(address)
  }, [file])
  return url
}

export function ReceiptPicture({ file, alt, open }: { file: Blob; alt: string; open?: string }) {
  const url = useFileUrl(file)
  if (!url) return null
  return (
    <figure>
      <img src={url} alt={alt} className="mx-auto max-h-96 rounded-2xl border border-line object-contain" />
      {open && <figcaption className="mt-1 text-center"><a href={url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-teal hover:underline">{open}<ExternalLink className="size-4" aria-hidden /></a></figcaption>}
    </figure>
  )
}

/** The stored receipt. It is fetched with the reader's own access and never has a public address. */
export function StoredReceipt({ id, version, alt, open, loading, failed }: { id: string; version: number; alt: string; open: string; loading: ReactNode; failed: (error: unknown, retry: () => void) => ReactNode }) {
  const receipt = useReceipt(id, version)
  if (receipt.isPending) return loading
  if (receipt.isError) return failed(receipt.error, () => receipt.refetch())
  return <ReceiptPicture file={receipt.data} alt={alt} open={open} />
}
