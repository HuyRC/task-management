import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from '../../../store/toastStore';

/** Opens Quick AI from any page and protects edits in open dialogs. */
export default function GlobalQuickAiListener() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;
      if (!isCtrlOrMeta) return;

      const isQ = e.code === 'KeyQ' || e.key?.toLowerCase() === 'q';
      if (!isQ) return;

      const activeModal = document.querySelector('[role="dialog"], [data-modal="true"]');
      if (activeModal) {
        e.preventDefault();
        e.stopPropagation();

        const isQuickAiModal =
          (activeModal.matches('[data-quickai-modal="true"]') ||
            Boolean(activeModal.querySelector('[data-quickai-modal="true"]'))) &&
          !document.querySelector('[data-quickai-detail="true"]');

        if (isQuickAiModal) {
          toast.info('Bạn đang sử dụng QuickAI rồi!');
          const quickInput = activeModal.querySelector<HTMLInputElement>('input[type="text"], textarea');
          quickInput?.focus();
          return;
        }

        toast.warning(
          'Bạn đang thao tác dang dở. Vui lòng hoàn thành hoặc Đóng/Hủy cửa sổ hiện tại trước khi dùng QuickAI!'
        );

        const modalContent =
          activeModal.querySelector<HTMLElement>('[class*="content"]') || (activeModal as HTMLElement);
        if (modalContent) {
          modalContent.classList.remove('shake-modal-warning');
          void modalContent.offsetWidth; // Restart the warning animation on repeated shortcuts.
          modalContent.classList.add('shake-modal-warning');
          setTimeout(() => {
            modalContent.classList.remove('shake-modal-warning');
          }, 600);
        }
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      if (location.pathname === '/tasks') {
        window.dispatchEvent(new CustomEvent('quickai:focus'));
      } else {
        // The query parameter carries the shortcut intent across navigation.
        navigate('/tasks?quickai=focus');
      }
    };

    // Handle the shortcut before other keydown handlers.
    window.addEventListener('keydown', handleGlobalKeyDown, true);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown, true);
  }, [location.pathname, navigate]);

  return null;
}
