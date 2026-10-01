import React, { useState, useEffect } from 'react';
import { Shield, ScanLine, Upload, Camera, Menu, X, ChevronRight, Lock, ArrowLeft, Activity, Globe, CheckCircle, AlertTriangle, Clock, Trash2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import CameraScanner from './components/CameraScanner';
import UploadQR from './components/UploadQR';
import AILoadingScreen from './components/AILoadingScreen';
import ResultDashboard from './components/ResultDashboard';
import Footer from './components/Footer';

const backendUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000';

function toScanResult(data) {
  return {
    isSafe: data.analysis.status === 'Safe',
    url: data.url,
    riskScore: data.analysis.risk_score,
    threatLevel: data.analysis.risk_level.toUpperCase(),
    warnings: data.analysis.reasons || [],
    source: data.analysis.source,
    context: data.context,
    qrPolygon: data.qr_polygon,
  };
}

export default function App() {
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('hero');
  const [isProcessing, setIsProcessing] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [scanHistory, setScanHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('qrshield_history');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  // Persist history to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('qrshield_history', JSON.stringify(scanHistory));
  }, [scanHistory]);

  const addToHistory = (result) => {
    const entry = {
      id: Date.now(),
      url: result.url,
      isSafe: result.isSafe,
      riskScore: result.riskScore,
      threatLevel: result.threatLevel,
      timestamp: new Date().toLocaleString('vi-VN'),
    };
    setScanHistory(prev => [entry, ...prev].slice(0, 20)); // keep last 20
  };

  const clearHistory = () => {
    setScanHistory([]);
    localStorage.removeItem('qrshield_history');
  };

  const navigateToWorkspace = (tab) => {
    setActiveTab(tab);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const handleHome = (event) => {
    event.preventDefault();
    navigateToWorkspace('hero');
  };



  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleProcess = async (extractedUrl) => {
    if (typeof extractedUrl !== 'string' || !extractedUrl) {
        console.error("Invalid URL passed to handleProcess", extractedUrl);
        extractedUrl = "http://example.com/suspicious-link";
    }

    setIsProcessing(true);
    
    try {
      // Ensure the AI loading screen shows for at least a few seconds for UX
      const startTime = Date.now();
      
      const response = await fetch(`${backendUrl}/api/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url: extractedUrl }),
      });
      
      const data = await response.json();
      
      const elapsed = Date.now() - startTime;
      if (elapsed < 4000) {
        await new Promise(resolve => setTimeout(resolve, 4000 - elapsed));
      }
      
      setIsProcessing(false);
      
      if (data.success && data.analysis) {
        const resultObj = toScanResult(data);
        setScanResult(resultObj);
        addToHistory(resultObj);
      } else {
        throw new Error(data.error || "Analysis failed");
      }
      
    } catch (error) {
      console.error("Error communicating with backend, running client-side heuristics fallback:", error);
      setIsProcessing(false);
      
      // Client-side heuristics fallback logic
      let riskScore = 0;
      const warnings = ["Đang dùng quy tắc dự phòng trên trình duyệt."];
      let isSafe = true;
      let threatLevel = "LOW RISK";
      let summary = "";
      
      try {
        // Simple URL parsing
        let cleanUrl = extractedUrl;
        if (!/^https?:\/\//i.test(cleanUrl) && !/^upi:\/\//i.test(cleanUrl)) {
          cleanUrl = 'http://' + cleanUrl;
        }
        
        const parsed = new URL(cleanUrl);
        const hostname = parsed.hostname.toLowerCase();
        
        // Safe payment schemes check
        const safePaymentSchemes = ['upi', 'paytmmp', 'phonepe', 'gpay', 'bhim'];
        const scheme = parsed.protocol.replace(':', '').toLowerCase();
        
        if (safePaymentSchemes.includes(scheme)) {
          riskScore = 2;
          warnings.push(`Giao thức thanh toán: ${scheme.toUpperCase()}.`);
        } else {
          // Check HTTP
          if (parsed.protocol === 'http:') {
            riskScore += 15;
            warnings.push("Liên kết sử dụng HTTP.");
          }
          
          // Check raw IP
          if (/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) {
            riskScore += 35;
            warnings.push("URL dùng địa chỉ IP trực tiếp.");
          }
          
          // Check suspicious TLDs
          const suspiciousTlds = ['.xyz', '.top', '.pw', '.cc', '.tk', '.ml', '.ga', '.cf', '.gq'];
          if (suspiciousTlds.some(tld => hostname.endsWith(tld))) {
            riskScore += 20;
            warnings.push("Quy tắc dự phòng đánh dấu đuôi tên miền này.");
          }
          
          // Whitelist check
          const trustedDomains = [
            'google.com', 'youtube.com', 'facebook.com', 'instagram.com',
            'twitter.com', 'x.com', 'linkedin.com', 'github.com',
            'microsoft.com', 'apple.com', 'amazon.com', 'wikipedia.org',
            'whatsapp.com', 'netflix.com', 'spotify.com', 'stackoverflow.com',
            'reddit.com', 'paypal.com', 'paypal.me', 'docs.google.com', 'forms.gle'
          ];
          const isTrusted = trustedDomains.some(td => hostname === td || hostname.endsWith('.' + td));
          
          if (isTrusted) {
            riskScore = 5;
            warnings.push("Tên miền thuộc danh sách dịch vụ đã biết.");
          }
        }
      } catch (err) {
        riskScore += 25;
        warnings.push("Chưa đọc được đầy đủ cấu trúc URL.");
      }
      
      isSafe = riskScore < 35;
      threatLevel = riskScore >= 60 ? "HIGH RISK" : riskScore >= 35 ? "MEDIUM RISK" : "LOW RISK";
      summary = isSafe 
        ? "No significant structural threats detected by offline scanner."
        : "Suspicious indicators found by offline scanner. Proceed with caution.";
        
      const errorResult = {
        isSafe,
        url: extractedUrl,
        riskScore,
        threatLevel,
        summary,
        warnings,
        source: 'browser_rules',
      };
      
      setScanResult(errorResult);
      addToHistory(errorResult);
    }
    
    setActiveTab('result');
  };

  const handleUpload = async (file, preview, selectedAt) => {
    setIsProcessing(true);
    try {
      const body = new FormData();
      body.append('image', file);
      const response = await fetch(`${backendUrl}/api/analyze-image?phase=url`, {
        method: 'POST',
        body,
        signal: AbortSignal.timeout(180000),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success) {
        return data?.error || 'Máy chủ chưa xử lý được ảnh. Hãy kiểm tra backend QR Shield.';
      }
      const result = { ...toScanResult(data), preview, selectedAt, contextDone: Boolean(data.context), context: data.context ?? {
        trang_thai: 'Đang đọc tên đơn vị trên poster…', ten_mien: new URL(data.url).hostname
      } };
      setScanResult(result);
      addToHistory(result);
      setActiveTab('result');
      // Older servers return OCR with the first response.
      if (data.context) return null;
      fetch(`${backendUrl}/api/analyze-image`, {
        method: 'POST', body, signal: AbortSignal.timeout(180000)
      }).then(async response => {
        if (!response.ok) throw new Error('OCR');
        const full = await response.json();
        if (!full.context || full.url !== data.url) throw new Error('OCR');
        setScanResult(current => current === result ? { ...result, contextDone: true, context: full.context } : current);
      }).catch(error => {
        const ly_do = error.name === 'TimeoutError' ? 'Đối chiếu chữ vượt quá 180 giây.' : 'Không nhận được kết quả đối chiếu chữ.';
        setScanResult(current => current === result ? { ...result, contextDone: true, context: {
          ...result.context, trang_thai: 'Chưa đủ căn cứ', ly_do
        } } : current);
      });
      return null;
    } catch {
      return 'Chưa nhận được kết quả từ máy chủ. Hãy thử lại.';
    } finally {
      setIsProcessing(false);
    }
  };


  return (
    <div className="min-h-screen bg-[#050B14] text-gray-300 font-sans selection:bg-cyan-500/30 overflow-x-hidden">
      {/* Background glow effects */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] rounded-full bg-cyan-900/20 blur-[120px]" />
        <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-blue-900/20 blur-[120px]" />
      </div>

      {/* Sticky Navbar */}
      <nav className={`fixed w-full z-50 transition-all duration-300 ${isScrolled ? 'bg-[#050B14]/80 backdrop-blur-md border-b border-cyan-500/20 py-4' : 'bg-transparent py-6'}`}>
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="flex items-center justify-between">
            {/* Logo */}
            <div 
              className="flex items-center gap-2 cursor-pointer group"
              onClick={() => navigateToWorkspace('hero')}
            >
              <div className="relative flex items-center justify-center w-10 h-10 rounded-lg bg-cyan-950 border border-cyan-500/30 group-hover:border-cyan-400 transition-colors">
                <Shield className="w-5 h-5 text-cyan-400" />
                <div className="absolute inset-0 bg-cyan-400/20 rounded-lg blur-sm opacity-0 group-hover:opacity-100 transition-opacity" />
              </div>
              <span className="text-xl font-bold text-white tracking-wide">
                QRShield <span className="text-cyan-400">AI</span>
              </span>
            </div>

            {/* Desktop Navigation */}
            <div className="hidden md:flex items-center gap-8">
              <a href="#home" onClick={handleHome} className="text-sm font-medium hover:text-cyan-400 transition-colors">Trang chủ</a>
              <a href="#features" className="text-sm font-medium hover:text-cyan-400 transition-colors">Tính năng</a>
              <a href="#about" className="text-sm font-medium hover:text-cyan-400 transition-colors">Giới thiệu</a>
              <button 
                onClick={() => navigateToWorkspace('camera')}
                className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-cyan-500/10 border border-cyan-500/50 text-cyan-400 text-sm font-semibold hover:bg-cyan-500 hover:text-black hover:shadow-[0_0_20px_rgba(34,211,238,0.4)] transition-all duration-300"
              >
                <ScanLine className="w-4 h-4" />
                <span>Quét mã QR</span>
              </button>
            </div>

            {/* Mobile Menu Button */}
            <button 
              className="md:hidden text-gray-400 hover:text-white"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation */}
        {mobileMenuOpen && (
          <motion.div 
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="absolute top-full left-0 w-full bg-[#0A1128]/95 backdrop-blur-lg border-b border-cyan-500/20 py-4 px-6 md:hidden flex flex-col gap-4"
          >
            <a href="#home" onClick={handleHome} className="text-base font-medium text-white hover:text-cyan-400">Trang chủ</a>
            <a href="#features" className="text-base font-medium text-white hover:text-cyan-400">Tính năng</a>
            <a href="#about" className="text-base font-medium text-white hover:text-cyan-400">Giới thiệu</a>
            <button 
              onClick={() => navigateToWorkspace('camera')}
              className="flex items-center justify-center gap-2 w-full px-5 py-3 mt-2 rounded-lg bg-cyan-500/10 border border-cyan-500/50 text-cyan-400 font-semibold"
            >
              <ScanLine className="w-5 h-5" />
              <span>Quét mã QR</span>
            </button>
          </motion.div>
        )}
      </nav>

      {/* Hero Section */}
      <section id="home" className="relative pt-28 pb-14 lg:pt-28 lg:pb-16 min-h-screen flex items-center md:z-10">
        <div className="w-full max-w-7xl mx-auto px-5 lg:px-8 grid lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] gap-8 lg:gap-10 items-center">
          
          {/* Left Content */}
          <motion.div 
            initial={{ opacity: 0, x: -50 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className="flex flex-col gap-8 text-center lg:text-left"
          >
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 text-xs font-medium uppercase tracking-wider w-fit mx-auto lg:mx-0">
              <Lock className="w-3 h-3" />
              <span>Bảo mật mã QR thế hệ mới</span>
            </div>
            
            <h1 className="text-4xl sm:text-5xl xl:text-6xl text-balance font-extrabold text-white leading-tight tracking-tight">
              Ứng dụng AI <br className="hidden lg:block" />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-blue-500 drop-shadow-[0_0_30px_rgba(34,211,238,0.3)]">
                Phát hiện nguy cơ
              </span>
            </h1>
            
            <p className="text-lg lg:text-xl text-gray-400 leading-relaxed max-w-2xl mx-auto lg:mx-0">
              Kiểm tra mã QR trước khi truy cập liên kết. QRShield phân tích cấu trúc URL và đối chiếu tên đơn vị trên ảnh để chỉ ra những dấu hiệu cần xem xét.
            </p>
            
            <div className="flex flex-col sm:flex-row items-center gap-4 justify-center lg:justify-start">
              <button 
                onClick={() => setActiveTab('upload')}
                className="flex items-center justify-center gap-2 w-full sm:w-auto px-8 py-4 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-bold hover:shadow-[0_0_30px_rgba(34,211,238,0.5)] hover:scale-105 transition-all duration-300"
              >
                <Upload className="w-5 h-5" />
                <span>Tải ảnh mã QR</span>
              </button>
              
              <button 
                onClick={() => setActiveTab('camera')}
                className="flex items-center justify-center gap-2 w-full sm:w-auto px-8 py-4 rounded-xl bg-white/5 border border-white/10 text-white font-bold hover:bg-white/10 hover:border-cyan-500/50 transition-all duration-300 group"
              >
                <Camera className="w-5 h-5 text-gray-400 group-hover:text-cyan-400 transition-colors" />
                <span>Quét bằng camera</span>
              </button>
            </div>
            
            <div className="flex items-center justify-center lg:justify-start gap-6 mt-4 text-sm text-gray-500">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]" />
                <span>Bảo vệ trước nguy cơ mới</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-cyan-500 shadow-[0_0_10px_rgba(34,211,238,0.5)]" />
                <span>Phân tích tức thời</span>
              </div>
            </div>
          </motion.div>

          {/* Right Area - Dynamic based on activeTab */}
          <div className={`relative flex min-w-0 flex-col items-center justify-center w-full ${activeTab === 'hero'
            ? 'lg:h-[600px]'
            : 'mobile-scan-screen max-md:fixed max-md:inset-0 max-md:z-[60] max-md:justify-start max-md:overflow-y-auto max-md:overscroll-contain max-md:bg-[#050B14] max-md:px-5 max-md:pb-[max(1.25rem,env(safe-area-inset-bottom))] max-md:pt-[max(1rem,env(safe-area-inset-top))]'}`}>
            {activeTab !== 'hero' && (
              <button 
                onClick={() => setActiveTab('hero')}
                className="self-start mb-3 flex items-center gap-2 text-cyan-500 hover:text-cyan-400 transition-colors z-20 max-md:sticky max-md:top-0 max-md:min-h-11 max-md:rounded-lg max-md:bg-[#050B14] max-md:pr-4"
              >
                <ArrowLeft className="w-5 h-5" />
                <span>Quay lại</span>
              </button>
            )}

            {activeTab === 'hero' && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 1, ease: "easeOut", delay: 0.2 }}
                className="relative w-full h-full flex items-center justify-center"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/10 to-blue-600/10 rounded-full blur-3xl animate-pulse" style={{ animationDuration: '4s' }} />
                
                <div className="relative w-full max-w-lg aspect-square">
                  {/* Outer rotating rings */}
                  <div className="absolute inset-4 border border-cyan-500/20 rounded-full animate-[spin_20s_linear_infinite]" />
                  <div className="absolute inset-8 border border-blue-500/20 rounded-full animate-[spin_15s_linear_infinite_reverse]" />
                  
                  {/* Main Illustration Image */}
                  <div className="absolute inset-0 flex items-center justify-center p-8">
                    <div className="relative w-full h-full rounded-2xl overflow-hidden border border-cyan-500/30 shadow-[0_0_50px_rgba(34,211,238,0.15)] bg-[#0A1128]/50 backdrop-blur-sm group">
                      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-cyan-400 to-transparent opacity-50 shadow-[0_0_10px_#22d3ee] animate-[bounce_3s_infinite]" />
                      <img 
                        src="/hero-illustration.png" 
                        alt="AI QR Code Phát hiện nguy cơ Illustration" 
                        className="w-full h-full object-cover mix-blend-screen opacity-90 group-hover:scale-105 transition-transform duration-700"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#050B14] via-transparent to-transparent" />
                      
                      {/* Scanning line effect */}
                      <div className="absolute top-0 left-0 w-full h-[2px] bg-cyan-400 shadow-[0_0_15px_#22d3ee] animate-[scan_3s_ease-in-out_infinite]" style={{
                        boxShadow: '0 0 10px 2px rgba(34, 211, 238, 0.5), 0 0 20px 5px rgba(34, 211, 238, 0.3)'
                      }} />
                      <style>{`
                        @keyframes scan {
                          0%, 100% { top: 10%; opacity: 0; }
                          10%, 90% { opacity: 1; }
                          50% { top: 90%; }
                        }
                      `}</style>
                    </div>
                  </div>
                </div>
                
                {/* Floating badges */}
                <motion.div 
                  animate={{ y: [0, -10, 0] }}
                  transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                  className="absolute top-1/4 -left-4 bg-[#0A1128]/80 backdrop-blur-md border border-green-500/30 px-4 py-3 rounded-xl flex items-center gap-3 shadow-lg"
                >
                  <div className="w-8 h-8 rounded-full bg-green-500/20 flex items-center justify-center">
                    <Shield className="w-4 h-4 text-green-400" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 font-medium">Trạng thái</p>
                    <p className="text-sm font-bold text-white">Sẵn sàng quét</p>
                  </div>
                </motion.div>
                
                <motion.div 
                  animate={{ y: [0, 10, 0] }}
                  transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
                  className="absolute bottom-1/4 -right-4 bg-[#0A1128]/80 backdrop-blur-md border border-cyan-500/30 px-4 py-3 rounded-xl flex items-center gap-3 shadow-lg"
                >
                  <div className="w-8 h-8 rounded-full bg-cyan-500/20 flex items-center justify-center">
                    <ScanLine className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div>
                    <p className="text-xs text-gray-400 font-medium">Phân tích bằng AI</p>
                    <p className="text-sm font-bold text-white">Cảnh báo: 0</p>
                  </div>
                </motion.div>
              </motion.div>
            )}

            {activeTab === 'upload' && (
              <motion.div 
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="w-full flex flex-col items-center"
              >
                <div className="w-full mb-8 text-center">
                  <h2 className="text-2xl font-bold text-white mb-2">Tải ảnh mã QR</h2>
                  <p className="text-gray-400">Chọn ảnh chứa mã QR để phân tích.</p>
                </div>
                <UploadQR onUpload={handleUpload} />
              </motion.div>
            )}

            {activeTab === 'camera' && (
              <motion.div 
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                className="w-full flex flex-col items-center"
              >
                <div className="w-full mb-8 text-center">
                  <h2 className="text-2xl font-bold text-white mb-2">Quét trực tiếp bằng camera</h2>
                  <p className="text-gray-400">Hướng camera vào mã QR cần kiểm tra.</p>
                </div>
                <CameraScanner onScan={handleProcess} />
              </motion.div>
            )}

            {activeTab === 'result' && (
              <motion.div 
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="w-full flex flex-col items-center"
              >
                <ResultDashboard 
                  result={scanResult} 
                  onClose={() => setActiveTab('hero')} 
                />
              </motion.div>
            )}
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-24 bg-[#050B14] relative z-10 border-t border-cyan-500/10">
        <div className="max-w-7xl mx-auto px-6 lg:px-8">
          <div className="text-center mb-16">
            <h2 className="text-3xl md:text-5xl font-bold text-white mb-4">Phân tích nguy cơ từ mã QR</h2>
            <p className="text-gray-400 max-w-2xl mx-auto">Tìm hiểu các phương pháp phân tích và những dấu hiệu giúp nhận biết liên kết đáng ngờ.</p>
          </div>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[
              { icon: <ScanLine />, title: "Nhận diện mã QR", desc: "Đọc mã QR và hiển thị đường dẫn được mã hóa." },
              { icon: <Shield />, title: "Nhận diện nguy cơ mới", desc: "Mô hình đánh giá các đặc trưng của đường dẫn mới." },
              { icon: <Lock />, title: "Quyền riêng tư", desc: "Lịch sử quét được lưu trong trình duyệt trên thiết bị." },
              { icon: <Activity />, title: "Phân tích hành vi", desc: "Liên kết chuyển hướng có thể che giấu địa chỉ cuối cùng." },
              { icon: <Globe />, title: "Cơ sở dữ liệu về mối đe dọa", desc: "Dữ liệu về liên kết lừa đảo là một nguồn tham khảo khi đánh giá nguy cơ." },
              { icon: <CheckCircle />, title: "Duyệt web an toàn", desc: "Xem địa chỉ trong mã QR trước khi quyết định truy cập." }
            ].map((f, i) => (
              <div key={i} className="p-6 rounded-2xl bg-[#0A1128]/50 border border-cyan-500/10 hover:border-cyan-500/30 transition-colors group">
                <div className="w-12 h-12 rounded-xl bg-cyan-500/10 text-cyan-400 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
                  {f.icon}
                </div>
                <h3 className="text-xl font-semibold text-white mb-2">{f.title}</h3>
                <p className="text-gray-400 text-sm leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* About Section */}
      <section id="about" className="py-24 bg-[#0A1128] relative z-10 border-t border-cyan-500/10">
        <div className="max-w-7xl mx-auto px-6 lg:px-8 grid lg:grid-cols-2 gap-12 items-center">
          <div className="order-2 lg:order-1 relative h-96 rounded-2xl overflow-hidden border border-cyan-500/20 shadow-[0_0_30px_rgba(34,211,238,0.1)]">
            <div className="absolute inset-0 bg-gradient-to-br from-cyan-900/40 to-blue-900/40 mix-blend-overlay z-10" />
            <img src="https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?q=80&w=2070&auto=format&fit=crop" alt="An toàn thông tin" className="w-full h-full object-cover" />
          </div>
          
          <div className="order-1 lg:order-2 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs font-medium uppercase tracking-wider">
              <AlertTriangle className="w-3 h-3" />
              <span>Lừa đảo qua mã QR</span>
            </div>
            <h2 className="text-3xl md:text-5xl font-bold text-white">Vì sao cần QRShield?</h2>
            <p className="text-gray-400 leading-relaxed text-lg">
              Người dùng khó biết một mã QR dẫn đến đâu chỉ bằng cách nhìn vào hình. Kẻ gian có thể lợi dụng đặc điểm này để giấu liên kết lừa đảo, một thủ đoạn được gọi là <strong>quishing</strong>.
            </p>
            <p className="text-gray-400 leading-relaxed">
              QRShield giúp bạn đọc đường dẫn, xem căn cứ cảnh báo và đối chiếu thông tin trên ảnh trước khi quyết định mở liên kết.
            </p>
          </div>
        </div>
      </section>

      {/* Scan History Section */}
      {scanHistory.length > 0 && (
        <section id="history" className="py-24 bg-[#050B14] relative z-10 border-t border-cyan-500/10">
          <div className="max-w-7xl mx-auto px-6 lg:px-8">
            <div className="flex items-center justify-between mb-12">
              <div>
                <h2 className="text-3xl md:text-5xl font-bold text-white mb-2">Lịch sử quét</h2>
                <p className="text-gray-400">Lịch sử quét được lưu trên thiết bị này.</p>
              </div>
              <button
                onClick={clearHistory}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm font-medium hover:bg-red-500/20 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden sm:inline">Xóa lịch sử</span>
              </button>
            </div>

            <div className="space-y-3">
              <AnimatePresence>
                {scanHistory.map((entry, i) => (
                  <motion.div
                    key={entry.id}
                    data-risk={entry.threatLevel}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ delay: i * 0.05 }}
                    className={`flex items-center gap-4 p-4 rounded-xl border transition-colors ${
                      entry.isSafe
                        ? 'bg-green-500/5 border-green-500/15 hover:border-green-500/30'
                        : 'bg-red-500/5 border-red-500/15 hover:border-red-500/30'
                    }`}
                  >
                    {/* Status Indicator */}
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${
                      entry.isSafe ? 'bg-green-500/10' : 'bg-red-500/10'
                    }`}>
                      {entry.isSafe
                        ? <CheckCircle className="w-5 h-5 text-green-400" />
                        : <AlertTriangle className="w-5 h-5 text-red-400" />
                      }
                    </div>

                    {/* URL and details */}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-white truncate">{entry.url}</p>
                      <div className="flex items-center gap-3 mt-1">
                        <span className={`text-xs font-semibold uppercase tracking-wide ${
                          entry.isSafe ? 'text-green-400' : 'text-red-400'
                        }`}>
                          {({'LOW RISK':'Mức thấp','MEDIUM RISK':'Mức trung bình','HIGH RISK':'Mức cao'})[entry.threatLevel] || entry.threatLevel}
                        </span>
                        <span className="text-xs text-gray-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {entry.timestamp}
                        </span>
                      </div>
                    </div>

                    {/* Risk Score Badge */}
                    <div className={`px-3 py-1.5 rounded-lg text-sm font-bold shrink-0 ${
                      entry.isSafe
                        ? 'bg-green-500/10 text-green-400 border border-green-500/20'
                        : 'bg-red-500/10 text-red-400 border border-red-500/20'
                    }`}>
                      {entry.riskScore}%
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </section>
      )}

      {/* Footer */}
      <Footer />

      {/* Render AI Loading Screen when processing */}
      {isProcessing && <AILoadingScreen />}
    </div>
  );
}
