import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/network/api_client.dart';
import '../core/sync/sync_manager.dart';
import '../main.dart';
import 'pair_desktop_screen.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final TextEditingController _usernameController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();

  String _storeName = 'Medical Store';
  String _serverUrl = '';
  bool _isHostOnline = false;
  bool _isLoggingIn = false;
  bool _obscurePassword = true;
  String? _errorMessage;

  @override
  void initState() {
    super.initState();
    _loadHostAndStore();
  }

  @override
  void dispose() {
    _usernameController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _loadHostAndStore() async {
    final prefs = await SharedPreferences.getInstance();
    final cachedStore = prefs.getString('store_name');
    final url = await ApiClient.instance.getServerUrl();
    final online = await ApiClient.instance.pingServer();

    String resolvedStore = (cachedStore != null && cachedStore.isNotEmpty)
        ? cachedStore
        : 'Medical Store';

    if (online) {
      try {
        final storeRes = await ApiClient.instance.fetchStoreProfile();
        final storeMap = storeRes['store'] as Map<String, dynamic>?;
        final name = (storeMap?['store_name'] as String?)?.trim();
        if (name != null && name.isNotEmpty) {
          resolvedStore = name;
          await prefs.setString('store_name', resolvedStore);
        }
      } catch (_) {}
    }

    if (!mounted) return;
    setState(() {
      _serverUrl = url;
      _isHostOnline = online;
      _storeName = resolvedStore;
    });
  }

  Future<void> _handleLogin() async {
    final username = _usernameController.text.trim();
    final password = _passwordController.text;

    if (username.isEmpty || password.isEmpty) {
      setState(() => _errorMessage = 'Please enter both username and password.');
      return;
    }

    setState(() {
      _isLoggingIn = true;
      _errorMessage = null;
    });

    try {
      final online = await ApiClient.instance.pingServer();
      if (!online) {
        final url = await ApiClient.instance.getServerUrl();
        throw Exception(
          'Desktop Host ($url) is unreachable. Pair your Desktop IP over Wi-Fi first.',
        );
      }

      final deviceId = await SyncManager.instance.getDeviceId();
      final res = await ApiClient.instance.loginUser(
        username: username,
        password: password,
        deviceId: deviceId,
        deviceName: 'Android Mobile',
      );

      final user = res['user'] as Map<String, dynamic>? ?? {};
      final store = res['store'] as Map<String, dynamic>? ?? {};
      final token = (res['token'] as String?) ?? '';
      final role = (user['role'] as String?) ?? 'STAFF';
      final fullName = (user['full_name'] as String?) ?? username;
      final storeName = (store['store_name'] as String?) ?? _storeName;

      final prefs = await SharedPreferences.getInstance();
      await prefs.setString('auth_token', token);
      await prefs.setString('user_role', role);
      await prefs.setString('user_name', fullName);
      await prefs.setString('username', username);
      await prefs.setString('store_name', storeName);

      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) => MainNavigationShell(
            initialRole: role,
            storeName: storeName,
          ),
        ),
      );
    } on DeviceConflictException catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoggingIn = false;
        _errorMessage = e.message;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _isLoggingIn = false;
        _errorMessage = e.toString().replaceFirst('Exception: ', '');
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFF0F172A),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 28),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Container(
                  width: 72,
                  height: 72,
                  decoration: BoxDecoration(
                    color: Colors.teal.shade700,
                    borderRadius: BorderRadius.circular(24),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.teal.withValues(alpha: 0.3),
                        blurRadius: 20,
                        offset: const Offset(0, 8),
                      ),
                    ],
                  ),
                  child: const Icon(Icons.local_pharmacy_rounded, color: Colors.white, size: 38),
                ),
                const SizedBox(height: 18),
                Text(
                  _storeName,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w900,
                    color: Colors.white,
                    letterSpacing: -0.4,
                  ),
                ),
                const SizedBox(height: 6),
                const Text(
                  'Single-Device Verified Login • Local Wi-Fi Sync',
                  style: TextStyle(fontSize: 12, color: Colors.white54, fontWeight: FontWeight.w500),
                ),
                const SizedBox(height: 22),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                  decoration: BoxDecoration(
                    color: _isHostOnline
                        ? const Color(0xFF10B981).withValues(alpha: 0.12)
                        : Colors.amber.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: _isHostOnline
                          ? const Color(0xFF10B981).withValues(alpha: 0.4)
                          : Colors.amber.withValues(alpha: 0.4),
                    ),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        _isHostOnline ? Icons.wifi : Icons.wifi_off,
                        color: _isHostOnline ? const Color(0xFF10B981) : Colors.amberAccent,
                        size: 18,
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              _isHostOnline ? 'Desktop Server Connected' : 'Desktop Server Offline',
                              style: TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.bold,
                                color: _isHostOnline ? const Color(0xFF10B981) : Colors.amberAccent,
                              ),
                            ),
                            Text(
                              _serverUrl.isEmpty ? 'Not paired' : _serverUrl,
                              style: const TextStyle(fontSize: 10, color: Colors.white60),
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                        ),
                      ),
                      TextButton(
                        onPressed: () async {
                          await Navigator.push(
                            context,
                            MaterialPageRoute(builder: (_) => const PairDesktopScreen()),
                          );
                          _loadHostAndStore();
                        },
                        child: Text(_isHostOnline ? 'Change' : 'Pair Host'),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 18),
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: const Color(0xFF1E293B),
                    borderRadius: BorderRadius.circular(24),
                    border: Border.all(color: Colors.white.withValues(alpha: 0.08)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'SIGN IN TO MOBILE TERMINAL',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.bold,
                          color: Colors.tealAccent,
                          letterSpacing: 1.1,
                        ),
                      ),
                      const SizedBox(height: 14),
                      if (_errorMessage != null) ...[
                        Container(
                          padding: const EdgeInsets.all(10),
                          margin: const EdgeInsets.only(bottom: 12),
                          decoration: BoxDecoration(
                            color: Colors.redAccent.withValues(alpha: 0.14),
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: Colors.redAccent.withValues(alpha: 0.5)),
                          ),
                          child: Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Icon(Icons.lock_outline, color: Colors.redAccent, size: 18),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Text(
                                  _errorMessage!,
                                  style: const TextStyle(color: Colors.white, fontSize: 12),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                      const Text(
                        'USERNAME',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.white54),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _usernameController,
                        textInputAction: TextInputAction.next,
                        style: const TextStyle(color: Colors.white, fontSize: 14),
                        decoration: _inputDecoration('Enter username', Icons.person_outline),
                      ),
                      const SizedBox(height: 14),
                      const Text(
                        'PASSWORD',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.white54),
                      ),
                      const SizedBox(height: 6),
                      TextField(
                        controller: _passwordController,
                        obscureText: _obscurePassword,
                        onSubmitted: (_) => _handleLogin(),
                        style: const TextStyle(color: Colors.white, fontSize: 14),
                        decoration: _inputDecoration('Enter password', Icons.lock_outline).copyWith(
                          suffixIcon: IconButton(
                            icon: Icon(
                              _obscurePassword ? Icons.visibility_off : Icons.visibility,
                              color: Colors.white54,
                              size: 18,
                            ),
                            onPressed: () => setState(() => _obscurePassword = !_obscurePassword),
                          ),
                        ),
                      ),
                      const SizedBox(height: 20),
                      SizedBox(
                        width: double.infinity,
                        height: 50,
                        child: ElevatedButton(
                          onPressed: _isLoggingIn ? null : _handleLogin,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: Colors.tealAccent,
                            foregroundColor: const Color(0xFF0F172A),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                            elevation: 0,
                          ),
                          child: _isLoggingIn
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(strokeWidth: 2, color: Color(0xFF0F172A)),
                                )
                              : const Text(
                                  'Sign In to Terminal',
                                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.bold),
                                ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      const Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(Icons.verified_user_outlined, size: 14, color: Colors.tealAccent),
                          SizedBox(width: 6),
                          Text(
                            'One password can only log in on one device at a time',
                            style: TextStyle(fontSize: 10, color: Colors.white54),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  InputDecoration _inputDecoration(String hint, IconData icon) {
    return InputDecoration(
      hintText: hint,
      hintStyle: const TextStyle(color: Colors.white30, fontSize: 13),
      prefixIcon: Icon(icon, color: Colors.white54, size: 18),
      filled: true,
      fillColor: const Color(0xFF0F172A),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.1)),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.1)),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: Colors.tealAccent),
      ),
    );
  }
}
