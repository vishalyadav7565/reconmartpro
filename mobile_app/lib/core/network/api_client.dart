import 'dart:convert';
import 'package:http/http.dart' as http;
import 'package:path/path.dart' as p;
import 'package:shared_preferences/shared_preferences.dart';
import '../../models/sale_model.dart';
import '../../models/scanned_invoice_model.dart';

class DuplicateInvoiceException implements Exception {
  final String message;
  DuplicateInvoiceException(this.message);

  @override
  String toString() => message;
}

class DeviceConflictException implements Exception {
  final String message;
  DeviceConflictException(this.message);

  @override
  String toString() => message;
}

class ApiClient {
  static final ApiClient instance = ApiClient._internal();
  static const String _prefKey = 'desktop_server_url';
  String? _serverUrl;

  ApiClient._internal();

  Future<String> getServerUrl() async {
    if (_serverUrl != null) return _serverUrl!;
    final prefs = await SharedPreferences.getInstance();
    _serverUrl = prefs.getString(_prefKey) ?? 'http://192.168.1.100:8000';
    return _serverUrl!;
  }

  Future<void> setServerUrl(String url) async {
    // Sanitize url
    var cleanUrl = url.trim();
    if (cleanUrl.endsWith('/')) {
      cleanUrl = cleanUrl.substring(0, cleanUrl.length - 1);
    }
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      cleanUrl = 'http://$cleanUrl';
    }
    _serverUrl = cleanUrl;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_prefKey, cleanUrl);
  }

  // Ping desktop server over local Wi-Fi
  Future<bool> pingServer() async {
    try {
      final baseUrl = await getServerUrl();
      final uri = Uri.parse('$baseUrl/api/system/ping');
      final res = await http.get(uri).timeout(const Duration(seconds: 4));
      return res.statusCode == 200;
    } catch (e) {
      return false;
    }
  }

  // Pull updates from Desktop
  Future<Map<String, dynamic>> pullChanges({
    required String deviceId,
    required int sinceRevision,
  }) async {
    final baseUrl = await getServerUrl();
    final uri = Uri.parse('$baseUrl/api/sync/pull');

    final response = await http.post(
      uri,
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'device_id': deviceId,
        'since_revision': sinceRevision,
      }),
    ).timeout(const Duration(seconds: 15));

    if (response.statusCode == 200) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    } else {
      throw Exception('Pull failed: ${response.statusCode} ${response.body}');
    }
  }

  // Push pending offline sales & physical stock audits to Desktop
  Future<Map<String, dynamic>> pushChanges({
    required String deviceId,
    required List<OfflineSaleInvoice> offlineSales,
    List<Map<String, dynamic>> stockAudits = const [],
  }) async {
    final baseUrl = await getServerUrl();
    final uri = Uri.parse('$baseUrl/api/sync/push');

    final payload = {
      'device_id': deviceId,
      'offline_sales': offlineSales.map((s) => s.toApiJson()).toList(),
      'stock_audits': stockAudits,
    };

    final response = await http.post(
      uri,
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode(payload),
    ).timeout(const Duration(seconds: 20));

    if (response.statusCode == 200) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    } else {
      throw Exception('Push failed: ${response.statusCode} ${response.body}');
    }
  }

  String _extractErrorDetail(String body, int statusCode) {
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map<String, dynamic> && decoded['detail'] != null) {
        return decoded['detail'].toString();
      }
    } catch (_) {}
    return 'Request failed ($statusCode): $body';
  }

  // Upload a physical bill photo or PDF for RapidOCR extraction on Desktop Host
  Future<ScannedInvoiceResult> scanPurchaseInvoice({
    required String filePath,
    String? fileName,
    bool enhance = true,
    int rotateDeg = 0,
  }) async {
    final baseUrl = await getServerUrl();
    final uri = Uri.parse('$baseUrl/api/purchases/scan-invoice');
    final request = http.MultipartRequest('POST', uri);

    request.fields['enhance'] = enhance.toString();
    request.fields['rotate_deg'] = rotateDeg.toString();

    final resolvedName = (fileName != null && fileName.trim().isNotEmpty)
        ? fileName.trim()
        : p.basename(filePath);

    request.files.add(
      await http.MultipartFile.fromPath(
        'file',
        filePath,
        filename: resolvedName,
      ),
    );

    final streamed = await request.send().timeout(const Duration(seconds: 120));
    final response = await http.Response.fromStream(streamed).timeout(const Duration(seconds: 120));

    if (response.statusCode == 200) {
      final decoded = jsonDecode(response.body) as Map<String, dynamic>;
      return ScannedInvoiceResult.fromJson(decoded);
    } else {
      throw Exception(_extractErrorDetail(response.body, response.statusCode));
    }
  }

  // Import verified OCR invoice items into Desktop inventory & purchase ledger
  Future<Map<String, dynamic>> importVerifiedInvoice(
    Map<String, dynamic> payload,
  ) async {
    final baseUrl = await getServerUrl();
    final uri = Uri.parse('$baseUrl/api/purchases/import-verified');

    final response = await http.post(
      uri,
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode(payload),
    ).timeout(const Duration(seconds: 30));

    if (response.statusCode == 200 || response.statusCode == 201) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    } else if (response.statusCode == 409) {
      throw DuplicateInvoiceException(
        _extractErrorDetail(response.body, response.statusCode),
      );
    } else {
      throw Exception(_extractErrorDetail(response.body, response.statusCode));
    }
  }

  // Fetch registered Medical Store name & branding
  Future<Map<String, dynamic>> fetchStoreProfile() async {
    final baseUrl = await getServerUrl();
    final uri = Uri.parse('$baseUrl/api/auth/store');
    final response = await http.get(uri).timeout(const Duration(seconds: 6));
    if (response.statusCode == 200) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    throw Exception(_extractErrorDetail(response.body, response.statusCode));
  }

  // Single-device enforced login
  Future<Map<String, dynamic>> loginUser({
    required String username,
    required String password,
    required String deviceId,
    String deviceName = 'Android Mobile',
  }) async {
    final baseUrl = await getServerUrl();
    final uri = Uri.parse('$baseUrl/api/auth/login');
    final response = await http.post(
      uri,
      headers: {'Content-Type': 'application/json'},
      body: jsonEncode({
        'username': username.trim(),
        'password': password,
        'device_id': deviceId,
        'device_name': deviceName,
      }),
    ).timeout(const Duration(seconds: 10));

    if (response.statusCode == 200) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    } else if (response.statusCode == 409) {
      throw DeviceConflictException(
        _extractErrorDetail(response.body, response.statusCode),
      );
    } else {
      throw Exception(_extractErrorDetail(response.body, response.statusCode));
    }
  }

  // Validate active single-device session
  Future<Map<String, dynamic>> validateSession({
    required String token,
    required String deviceId,
  }) async {
    final baseUrl = await getServerUrl();
    final uri = Uri.parse(
      '$baseUrl/api/auth/session?token=${Uri.encodeComponent(token)}&device_id=${Uri.encodeComponent(deviceId)}',
    );
    final response = await http.get(uri).timeout(const Duration(seconds: 6));
    if (response.statusCode == 200) {
      return jsonDecode(response.body) as Map<String, dynamic>;
    }
    return {'valid': false};
  }

  // Release single-device session on logout
  Future<void> logoutUser({
    required String token,
    required String deviceId,
    String username = '',
  }) async {
    try {
      final baseUrl = await getServerUrl();
      final uri = Uri.parse('$baseUrl/api/auth/logout');
      await http.post(
        uri,
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({
          'token': token,
          'device_id': deviceId,
          'username': username,
        }),
      ).timeout(const Duration(seconds: 5));
    } catch (_) {}
  }

  // Fetch low-stock & before-empty medicines directly from Desktop Host
  Future<List<Map<String, dynamic>>> fetchLowStockAlerts() async {
    final baseUrl = await getServerUrl();
    final uri = Uri.parse('$baseUrl/api/inventory/low-stock');
    final response = await http.get(uri).timeout(const Duration(seconds: 6));
    if (response.statusCode == 200) {
      final decoded = jsonDecode(response.body) as List<dynamic>;
      return decoded.map((e) => Map<String, dynamic>.from(e as Map)).toList();
    }
    throw Exception(_extractErrorDetail(response.body, response.statusCode));
  }
}
