import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api.js';
import { soundEffects } from '../../utils/soundEffects.js';

export const ReportModal = ({ isOpen, onClose, targetId, targetType }) => {
  const [reason, setReason] = useState('Spam or Scam');
  const [details, setDetails] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async () => {
    soundEffects.playClick();
    setSubmitting(true);
    try {
      await api.post('/users/report', {
        targetId,
        targetType,
        reason,
        details,
      });
      setDetails('');
      toast.success('Report submitted. Thank you for keeping PravahChat safe.');
      onClose();
    } catch {
      toast.error('Failed to submit report');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-md flex items-center justify-center z-50 p-4">
      <div className="glass-modal rounded-3xl w-full max-w-md p-6 shadow-2xl border border-white/10 animate-pop-in">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-2">
            <Flag className="w-5 h-5 text-red-400" />
            <h3 className="text-lg font-bold text-white">File a Safety Report</h3>
          </div>
          <button onClick={onClose} className="text-[#8696a0] hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <label className="block uppercase text-[#8696a0] font-semibold mb-1">Reason</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 bg-[#202c33] border border-white/10 rounded-xl text-white focus:outline-none"
            >
              <option value="Spam or Scam">Spam or Scam</option>
              <option value="Harassment or Abuse">Harassment or Abuse</option>
              <option value="Inappropriate Content">Inappropriate Content</option>
              <option value="Impersonation">Impersonation</option>
              <option value="Other">Other</option>
            </select>
          </div>

          <div>
            <label className="block uppercase text-[#8696a0] font-semibold mb-1">Additional Details (Optional)</label>
            <textarea
              rows="3"
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Provide context for our review team..."
              className="w-full px-3 py-2 bg-[#202c33] border border-white/10 rounded-xl text-white focus:outline-none focus:border-[#00a884]"
            />
          </div>

          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="w-full py-3 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white font-semibold rounded-xl transition cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </div>
    </div>
  );
};
