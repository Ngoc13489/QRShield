import React, { useLayoutEffect, useState } from 'react';
import { ShieldCheck, ShieldAlert, ArrowLeft, CheckCircle, Activity, Globe, Copy, Check } from 'lucide-react';
import { motion } from 'framer-motion';
import RiskMeter from './RiskMeter';
import WarningList from './WarningList';

function DisplayTime({ start, label }) {
  const [seconds, setSeconds] = useState(null);
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => setSeconds((performance.now() - start) / 1000));
    return () => cancelAnimationFrame(frame);
  }, [start]);
  return <p>{label}: {seconds === null ? '…' : seconds.toLocaleString('vi-VN', {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  }) + ' giây'}</p>;
}

export default function ResultDashboard({ result, onClose }) {
  const [copied, setCopied] = useState(false);
  const { isSafe, url, riskScore, threatLevel, warnings, source, context, preview, qrPolygon } = result;
  const sourceLabel = {
    random_forest: 'Mô hình Random Forest',
    domain_rule: 'Quy tắc tên miền của QR Shield',
    payment_rule: 'Quy tắc loại mã thanh toán',
    fallback_rules: 'Quy tắc dự phòng ở máy chủ',
    browser_rules: 'Quy tắc dự phòng trên trình duyệt',
  }[source];

  const handleCopy = () => {
    if (url) navigator.clipboard.writeText(url);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const theme = isSafe ? {
    bgGradient: "from-green-500/10 to-emerald-600/10",
    border: "border-green-500/30",
    text: "text-green-400",
    shadow: "shadow-[0_0_30px_rgba(34,197,94,0.15)]",
    badgeBg: "bg-green-500/10",
    ring1: "border-green-500/20",
    ring2: "border-green-500/10",
    warningBox: "bg-green-500/5",
    icon: <ShieldCheck className="w-7 h-7 text-green-400 drop-shadow-[0_0_15px_rgba(34,197,94,0.5)]" />
  } : {
    bgGradient: "from-red-500/10 to-rose-600/10",
    border: "border-red-500/30",
    text: "text-red-400",
    shadow: "shadow-[0_0_30px_rgba(var(--risk-accent-rgb,239,68,68),0.15)]",
    badgeBg: "bg-red-500/10",
    ring1: "border-red-500/20",
    ring2: "border-red-500/10",
    warningBox: "bg-red-500/5",
    icon: <ShieldAlert className="w-7 h-7 text-red-400 drop-shadow-[0_0_15px_rgba(var(--risk-accent-rgb,239,68,68),0.5)] animate-pulse" />
  };

  return (
    <div data-risk={threatLevel} className="w-full max-w-4xl mx-auto font-sans">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className={`relative w-full rounded-3xl border ${theme.border} bg-[#0A1128]/80 backdrop-blur-xl ${theme.shadow} overflow-hidden`}
      >
        {/* Animated Background Glow */}
        <div className={`absolute inset-0 bg-gradient-to-br ${theme.bgGradient} opacity-50`} />
        
        {/* Top Header Section */}
        <div className={`relative p-4 sm:p-5 border-b ${theme.border} flex items-center gap-3 sm:gap-5`}>
          {/* Status Icon */}
          <motion.div 
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 200, delay: 0.2 }}
            className={`hidden sm:flex w-12 h-12 rounded-full items-center justify-center bg-[#050B14] border-2 ${theme.border} shrink-0 relative`}
          >
            {/* Radar ring */}
            <div className={`absolute inset-[-3px] rounded-full border ${theme.ring1} animate-[spin_4s_linear_infinite]`} />
            <div className={`absolute inset-[-6px] rounded-full border ${theme.ring2} animate-[spin_6s_linear_infinite_reverse]`} />
            {theme.icon}
          </motion.div>

          {/* Status Details */}
          <div className="flex-1 min-w-0 text-left">
            <motion.div 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.3 }}
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-full ${theme.badgeBg} border ${theme.border} ${theme.text} text-xs font-bold uppercase tracking-widest mb-3`}
            >
              <Activity className="w-3 h-3" />
              <span>Mức cảnh báo URL · {({'HIGH RISK':'Cao','MEDIUM RISK':'Trung bình','LOW RISK':'Thấp'})[threatLevel] || threatLevel}</span>
            </motion.div>
            
            <motion.h2 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.4 }}
              className="text-xl sm:text-2xl font-extrabold text-white mb-2"
            >
              Phân tích rủi ro URL
            </motion.h2>
            
            <motion.p 
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.5 }}
              className="text-gray-400 text-sm md:text-base max-w-xl mx-auto md:mx-0"
            >
              {sourceLabel}
            </motion.p>
          </div>

          {/* Risk Score */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.6 }}
            className="flex flex-col items-center justify-center shrink-0"
          >
            <RiskMeter score={riskScore} size={82} />
          </motion.div>
        </div>

        {/* Content Section */}
        <div className="relative p-4 sm:p-5 grid md:grid-cols-2 gap-4 bg-[#050B14]/40">
          
          {/* Target URL */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.7 }}
            className="col-span-1 md:col-span-2 space-y-3"
          >
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Liên kết trong mã QR</h3>
            <div className="flex items-center gap-3 p-4 rounded-xl bg-gray-900/50 border border-gray-800 font-mono text-sm text-white group hover:border-gray-700 transition-colors">
              <Globe className="w-5 h-5 text-cyan-500 shrink-0" />
              <span className="flex-1 break-all line-clamp-2">{url}</span>
              <button 
                onClick={handleCopy}
                className="p-2 rounded-lg hover:bg-gray-800 text-gray-400 hover:text-cyan-400 transition-colors shrink-0"
                title="Sao chép liên kết"
              >
                {copied ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </motion.div>

          {result.selectedAt != null && (
            <div key={result.selectedAt} className="md:col-span-2 text-sm text-gray-300">
              <DisplayTime start={result.selectedAt} label="Từ lúc chọn ảnh đến khi hiện URL" />
              {context?.don_vi
                ? <DisplayTime start={result.selectedAt} label="Từ lúc chọn ảnh đến khi hiện tên đơn vị" />
                : <p>{result.contextDone ? 'Chưa xác định được tên đơn vị.' : 'Đang chờ tên đơn vị…'}</p>}
            </div>
          )}
          {context && (
            <section className="md:col-span-2 grid sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-4 rounded-xl border border-gray-800 bg-gray-900/50 p-4">
              {preview && (
                <figure className="relative self-start w-fit max-w-full mx-auto">
                  <img src={preview} alt="Ảnh tải lên có vùng mã QR được đánh dấu" className="max-w-full w-auto h-auto max-h-48 rounded-lg" />
                  {qrPolygon && (
                    <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"
                         className="absolute inset-0 h-full w-full pointer-events-none">
                      <polygon points={qrPolygon.map(point => point.join(',')).join(' ')}
                               fill="none" stroke="#22d3ee" strokeWidth="3" vectorEffect="non-scaling-stroke" />
                    </svg>
                  )}
                </figure>
              )}
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-gray-400">Đối chiếu đơn vị trong ảnh</h3>
                <p className={context.trang_thai === 'Đáng kiểm tra' ? 'text-amber-300 font-semibold' : 'text-white font-semibold'}>
                  {context.trang_thai}
                </p>
                <p>Đơn vị: {context.don_vi || 'Chưa xác định'}</p>
                <p className="break-all">Tên miền: {context.ten_mien || 'Không có'}</p>
                <p className="text-sm text-gray-300">{context.ly_do}</p>
                <p className="text-sm text-gray-400">Kết quả đối chiếu dựa trên danh sách tên miền đã cấu hình.</p>
              </div>
            </section>
          )}

          {/* Warning List */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.9 }}
            className="space-y-3 md:col-span-2"
          >
            <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">Căn cứ đánh giá</h3>
            {isSafe ? (
              <div className={`p-4 rounded-xl ${theme.warningBox} border ${theme.border}`}>
                {warnings && warnings.length > 0 ? (
                  <ul className="space-y-3">
                    {warnings.map((warn, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-gray-300">
                        <CheckCircle className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
                        <span>{warn}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="flex items-center gap-2 text-sm text-green-400">
                    <CheckCircle className="w-4 h-4" />
                    <span>Chưa ghi nhận dấu hiệu bất thường.</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full">
                <WarningList warnings={warnings} />
              </div>
            )}
          </motion.div>

        </div>

        {/* Footer Actions */}
        <div className={`relative px-5 py-3 border-t ${theme.border} bg-[#0A1128] flex flex-col md:flex-row items-center justify-between gap-4`}>
          
          <div className="flex flex-col-reverse sm:flex-row items-center gap-4 w-full md:w-auto">
            <button 
              onClick={onClose}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-gray-700 text-gray-300 font-semibold hover:bg-gray-800 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kiểm tra mã khác</span>
            </button>
          </div>
        </div>

      </motion.div>
    </div>
  );
}
