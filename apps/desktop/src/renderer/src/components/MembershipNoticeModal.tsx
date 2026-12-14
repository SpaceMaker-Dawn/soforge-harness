import { SoButton, SoModal } from 'soforge-design'
import { useI18n } from '@/i18n'
import type { MembershipNoticeReason } from './membershipNotice'

interface MembershipNoticeModalProps {
  open: boolean
  reason: MembershipNoticeReason | null
  checking?: boolean
  onClose: () => void
  onPrimary: () => void
}

export function MembershipNoticeModal({
  open,
  reason,
  checking = false,
  onClose,
  onPrimary,
}: MembershipNoticeModalProps) {
  const { t } = useI18n()

  const key = reason ?? 'noPermission'
  const title = t(`membershipNotice.${key}Title`)
  const description = t(`membershipNotice.${key}Desc`)
  const primaryText =
    reason === 'offline'
      ? t('membershipNotice.retry')
      : reason === 'licenseExpired' || reason === 'deviceCheck'
        ? t('membershipNotice.recheck')
        : t('membershipNotice.openPricing')

  return (
    <SoModal
      classNames={{ overlay: 'sf-modal-hit-safe' }}
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose()
      }}
      title={title}
      description={description}
      size="small"
      footer={
        <>
          <SoButton variant="secondary" size="small" onClick={onClose}>
            {t('membershipNotice.later')}
          </SoButton>
          <SoButton size="small" loading={checking} onClick={onPrimary}>
            {primaryText}
          </SoButton>
        </>
      }
    >
      {null}
    </SoModal>
  )
}