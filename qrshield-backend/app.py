from flask import Flask, request, jsonify
from flask_cors import CORS
from dataclasses import asdict
from io import BytesIO
import urllib.parse
import re
import os
from time import perf_counter
import joblib
import pandas as pd
from anh_qr import doc_anh, doc_qr, doi_chieu_anh
from doi_chieu import KetQua, lay_ten_mien

app = Flask(__name__)
# Enable CORS for all routes so frontend can communicate
CORS(app)

# --- ML Model Loading ---
MODEL_PATH = os.path.join(os.path.dirname(__file__), 'url_model.pkl')
ML_MODEL = None
ML_FEATURES = []

if os.path.exists(MODEL_PATH):
    try:
        model_data = joblib.load(MODEL_PATH)
        ML_MODEL = model_data['model']
        ML_FEATURES = model_data['features']
        print(f"Loaded ML model with {len(ML_FEATURES)} features.")
    except Exception as e:
        print(f"Error loading ML model: {e}")
else:
    print(f"Warning: ML model not found at {MODEL_PATH}. Heuristics will be used as fallback.")

def extract_lexical_features(url):
    """Extracts exactly the 27 structural features used during ML training."""
    parsed = urllib.parse.urlparse(url)
    hostname = parsed.netloc.lower().split(':')[0]
    path = parsed.path.lower()
    
    length_url = len(url)
    length_hostname = len(hostname)
    ip = 1 if re.match(r"^\d{1,3}(\.\d{1,3}){3}$", hostname) else 0
    nb_dots = url.count('.')
    nb_hyphens = url.count('-')
    nb_at = url.count('@')
    nb_qm = url.count('?')
    nb_and = url.count('&')
    nb_or = url.count('|')
    nb_eq = url.count('=')
    nb_underscore = url.count('_')
    nb_tilde = url.count('~')
    nb_percent = url.count('%')
    nb_slash = url.count('/')
    nb_star = url.count('*')
    nb_colon = url.count(':')
    nb_comma = url.count(',')
    nb_semicolumn = url.count(';')
    nb_dollar = url.count('$')
    nb_space = url.count(' ')
    nb_www = 1 if 'www' in hostname else 0
    nb_com = 1 if hostname.endswith('.com') else 0
    nb_dslash = url.count('//')
    http_in_path = 1 if 'http' in path else 0
    https_token = 1 if parsed.scheme == 'https' else 0
    
    digits_in_url = sum(c.isdigit() for c in url)
    ratio_digits_url = digits_in_url / length_url if length_url > 0 else 0
    
    digits_in_host = sum(c.isdigit() for c in hostname)
    ratio_digits_host = digits_in_host / length_hostname if length_hostname > 0 else 0
    
    feature_dict = {
        'length_url': length_url, 'length_hostname': length_hostname, 'ip': ip, 
        'nb_dots': nb_dots, 'nb_hyphens': nb_hyphens, 'nb_at': nb_at, 'nb_qm': nb_qm, 
        'nb_and': nb_and, 'nb_or': nb_or, 'nb_eq': nb_eq, 'nb_underscore': nb_underscore, 
        'nb_tilde': nb_tilde, 'nb_percent': nb_percent, 'nb_slash': nb_slash, 
        'nb_star': nb_star, 'nb_colon': nb_colon, 'nb_comma': nb_comma, 
        'nb_semicolumn': nb_semicolumn, 'nb_dollar': nb_dollar, 'nb_space': nb_space, 
        'nb_www': nb_www, 'nb_com': nb_com, 'nb_dslash': nb_dslash, 
        'http_in_path': http_in_path, 'https_token': https_token, 
        'ratio_digits_url': ratio_digits_url, 'ratio_digits_host': ratio_digits_host
    }
    return feature_dict

@app.route('/health', methods=['GET'])
def health_check():
    """Simple health check endpoint."""
    return jsonify({
        "status": "ok", 
        "message": "Backend is running!",
        "ml_model_loaded": ML_MODEL is not None
    })

@app.route('/api/analyze', methods=['POST'])
def analyze_qr_url():
    """Endpoint to receive an extracted URL and analyze it for quishing."""
    data = request.get_json()
    
    if not data or 'url' not in data:
        return jsonify({"error": "Missing 'url' in request body"}), 400
        
    url = data['url']
    
    try:
        # Perform AI/Heuristic Quishing Detection
        analysis_result = analyze_url(url)
        
        return jsonify({
            "success": True,
            "url": url,
            "analysis": analysis_result
        })
        
    except Exception as e:
        return jsonify({"error": f"Failed to analyze URL: {str(e)}"}), 500


@app.post("/api/analyze-image")
def analyze_image():
    start = perf_counter()
    image_limit = 10 * 1024 * 1024
    request.max_content_length = image_limit + 64 * 1024
    upload = request.files.get("image")
    if upload is None:
        return jsonify(error="Hãy tải một ảnh JPG hoặc PNG."), 400
    payload = upload.stream.read(image_limit + 1)
    if len(payload) > image_limit:
        return jsonify(error="Ảnh phải nhỏ hơn hoặc bằng 10 MB."), 413
    try:
        image = doc_anh(BytesIO(payload))
        url, polygon = doc_qr(image)
        decoded = perf_counter()
    except ValueError as error:
        return jsonify(error=str(error)), 422

    analysis = analyze_url(url)
    scored = perf_counter()
    timings = {"decode_ms": round((decoded - start) * 1000), "score_ms": round((scored - decoded) * 1000)}
    if request.args.get("phase") == "url":
        return jsonify(success=True, url=url, analysis=analysis, qr_polygon=polygon, timings=timings)
    try:
        context = doi_chieu_anh(image, url)
    except Exception:
        app.logger.exception("OCR failed during image analysis")
        context = KetQua("Chưa đủ căn cứ", lay_ten_mien(url), None, "Không đọc được chữ trên ảnh.")
    timings["ocr_context_ms"] = round((perf_counter() - scored) * 1000)
    app.logger.info("Image analysis timings (ms): %s", timings)
    return jsonify(success=True, url=url, analysis=analysis, context=asdict(context), qr_polygon=polygon, timings=timings)

def analyze_url(url):
    """
    AI Quishing Detection logic.
    1. Quick whitelist checks (Trusted Domains & Payments)
    2. Deep Machine Learning structural analysis (Random Forest)
    """
    parsed_url = urllib.parse.urlparse(url)
    domain = parsed_url.netloc.lower()
    domain_no_port = domain.split(':')[0]

    # ── 1. Safe payment schemes ──
    safe_payment_schemes = ['upi', 'paytmmp', 'phonepe', 'gpay', 'bhim']
    if parsed_url.scheme.lower() in safe_payment_schemes:
        return {
            "risk_score": 2,
            "source": "payment_rule",
            "risk_level": "Low Risk",
            "status": "Safe",
            "reasons": [
                "Đã nhận diện định dạng QR thanh toán.",
                f"Giao thức thanh toán: {parsed_url.scheme.upper()}.",
            ],
        }

    # ── 2. Trusted-domain whitelist ──
    trusted_domains = [
        'google.com', 'youtube.com', 'facebook.com', 'instagram.com',
        'twitter.com', 'x.com', 'linkedin.com', 'github.com',
        'microsoft.com', 'apple.com', 'amazon.com', 'wikipedia.org',
        'whatsapp.com', 'netflix.com', 'spotify.com', 'stackoverflow.com',
        'reddit.com', 'medium.com', 'zoom.us', 'discord.com',
        'paypal.com', 'paypal.me', 'dropbox.com', 'notion.so', 'figma.com',
        'vercel.app', 'netlify.app', 'herokuapp.com',
        'bit.ly', 'tinyurl.com', 'forms.gle', 'docs.google.com',
        'razorpay.com', 'paytm.com', 'phonepe.com', 'gpay.com',
        'stripe.com', 'square.com', 'venmo.com', 'cashapp.com',
        'payu.in', 'instamojo.com', 'bhimupi.org.in',
    ]

    is_trusted = any(
        domain_no_port == td or domain_no_port.endswith('.' + td)
        for td in trusted_domains
    )

    if is_trusted:
        safe_reasons = ["Tên miền thuộc dịch vụ đã biết. Chủ sở hữu và nội dung trang đích chưa được xác minh."]
        if parsed_url.scheme == 'https':
            safe_reasons.append("Liên kết sử dụng HTTPS.")
        return {
            "risk_score": 5,
            "source": "domain_rule",
            "risk_level": "Low Risk",
            "status": "Safe",
            "reasons": safe_reasons,
        }

    # ── 3. Machine Learning Analysis ──
    if ML_MODEL is not None:
        # Extract features
        features = extract_lexical_features(url)
        
        # Prepare DataFrame matching training columns
        df_features = pd.DataFrame([features])[ML_FEATURES]
        
        # Get probability of being phishing (class 1)
        phishing_prob = ML_MODEL.predict_proba(df_features)[0][1]
        
        # Convert to 0-100 risk score
        risk_score = int(phishing_prob * 100)
        reasons = [f"Điểm theo cấu trúc URL: {risk_score}/100. Nội dung trang đích chưa được xác minh."]
        
        if features['ip'] == 1:
            reasons.append("URL dùng địa chỉ IP trực tiếp.")
        if parsed_url.scheme not in ('https', 'http', ''):
            reasons.append(f"Giao thức ít gặp '{parsed_url.scheme}'.")
        elif parsed_url.scheme == 'http':
            reasons.append("Liên kết sử dụng HTTP.")
            
        if risk_score >= 60:
            risk_level = "High Risk"
            status = "Malicious"
        elif risk_score >= 35:
            risk_level = "Medium Risk"
            status = "Suspicious"
        else:
            risk_level = "Low Risk"
            status = "Safe"
            reasons.append("Mô hình ghi nhận ít dấu hiệu bất thường trong cấu trúc URL.")
            
        return {
            "risk_score": risk_score,
            "source": "random_forest",
            "risk_level": risk_level,
            "status": status,
            "reasons": reasons,
        }

    # ── Fallback Heuristics (if ML fails to load) ──
    risk_score = 0
    reasons = ["Mô hình chưa sẵn sàng. Điểm được tính theo quy tắc dự phòng."]
    
    if parsed_url.scheme not in ('https', 'http', ''):
        risk_score += 15
    elif parsed_url.scheme == 'http':
        risk_score += 10
    
    if re.match(r"^\d{1,3}(\.\d{1,3}){3}$", domain_no_port):
        risk_score += 35
        
    suspicious_tlds = ['.xyz', '.top', '.pw', '.cc', '.tk', '.ml', '.ga', '.cf', '.gq']
    if any(domain_no_port.endswith(tld) for tld in suspicious_tlds):
        risk_score += 20
        
    if risk_score >= 60:
        risk_level = "High Risk"
        status = "Malicious"
    elif risk_score >= 35:
        risk_level = "Medium Risk"
        status = "Suspicious"
    else:
        risk_level = "Low Risk"
        status = "Safe"

    return {
        "risk_score": risk_score,
        "source": "fallback_rules",
        "risk_level": risk_level,
        "status": status,
        "reasons": reasons,
    }

if __name__ == '__main__':
    # Bind to PORT if provided by environment, default to 5000
    port = int(os.environ.get("PORT", 5000))
    # Run on 0.0.0.0 so the app is accessible externally in production
    # Disable debug mode in production, enable if FLASK_ENV=development
    debug = os.environ.get("FLASK_ENV") == "development"
    app.run(host="0.0.0.0", port=port, debug=debug)
