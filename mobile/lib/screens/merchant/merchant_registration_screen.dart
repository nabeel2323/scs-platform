import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:file_picker/file_picker.dart';
import '../../core/theme.dart';
import '../../core/reference_data.dart';
import '../../l10n/app_localizations.dart';
import '../../providers/providers.dart';

/// 5-step merchant registration wizard mirroring the web /merchant/register page.
/// Steps: Profile → Business Details → Store Info → Documents → Review & Submit
class MerchantRegistrationScreen extends ConsumerStatefulWidget {
  const MerchantRegistrationScreen({super.key});
  @override
  ConsumerState<MerchantRegistrationScreen> createState() =>
      _MerchantRegistrationScreenState();
}

class _MerchantRegistrationScreenState
    extends ConsumerState<MerchantRegistrationScreen> {
  List<String> _steps(AppLocalizations l10n) => [
    l10n.registrationStepProfile,
    l10n.registrationStepBusiness,
    l10n.registrationStepStore,
    l10n.registrationStepDocuments,
    l10n.registrationStepReview,
  ];

  static const _orgTypes = ['WHOLESALER', 'RETAILER', 'LOGISTICS'];

  String _orgTypeLabel(String value, AppLocalizations l10n) => switch (value) {
    'WHOLESALER' => l10n.registrationWholesaler,
    'RETAILER' => l10n.registrationRetailer,
    _ => l10n.registrationLogisticsProvider,
  };

  static const _docTypes = ['COMMERCIAL_REG', 'TAX_CERT', 'BANK_LETTER', 'NATIONAL_ID'];

  String _docTypeLabel(String value, AppLocalizations l10n) => switch (value) {
    'COMMERCIAL_REG' => l10n.registrationCommercialRegistration,
    'TAX_CERT' => l10n.registrationTaxCertificate,
    'BANK_LETTER' => l10n.registrationBankLetter,
    _ => l10n.registrationNationalId,
  };

  final _pageCtrl = PageController();
  int _currentStep = 0;
  bool _submitting = false;
  String? _error;

  // Step 1: Profile
  final _fullNameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();

  // Step 2: Business
  final _orgNameCtrl = TextEditingController();
  final _legalNameCtrl = TextEditingController();
  String _orgType = 'WHOLESALER';
  String _country = 'SA';
  final _taxIdCtrl = TextEditingController();
  String _orgMode = 'create'; // 'create' a new org or 'join' via invite code
  final _inviteCodeCtrl = TextEditingController();

  // Step 3: Store
  final _displayNameCtrl = TextEditingController();
  final _descriptionCtrl = TextEditingController();
  String _currency = 'SAR';
  String _locale = 'ar';
  final _cityCtrl = TextEditingController();

  // Step 3b: Warehouse (optional)
  final _warehouseNameCtrl = TextEditingController();
  final _warehouseCityCtrl = TextEditingController();
  final _managerNameCtrl = TextEditingController();

  // Step 4: Documents
  final List<
      ({
        String docType,
        String fileName,
        int fileSize,
        String mimeType,
        List<int>? bytes
      })> _documents = [];
  String _newDocType = 'COMMERCIAL_REG';

  // Created IDs
  String? _createdOrgId;
  String? _createdStoreId;

  @override
  void dispose() {
    _pageCtrl.dispose();
    _fullNameCtrl.dispose();
    _emailCtrl.dispose();
    _orgNameCtrl.dispose();
    _legalNameCtrl.dispose();
    _taxIdCtrl.dispose();
    _inviteCodeCtrl.dispose();
    _displayNameCtrl.dispose();
    _descriptionCtrl.dispose();
    _cityCtrl.dispose();
    _warehouseNameCtrl.dispose();
    _warehouseCityCtrl.dispose();
    _managerNameCtrl.dispose();
    super.dispose();
  }

  void _goToStep(int step) {
    _pageCtrl.animateToPage(step,
        duration: const Duration(milliseconds: 300), curve: Curves.easeInOut);
    setState(() => _currentStep = step);
  }

  Future<void> _pickAndAddDocument() async {
    final result = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: ['pdf', 'jpg', 'jpeg', 'png', 'doc', 'docx'],
      withData: true,
    );
    if (result == null || result.files.isEmpty) return;
    final file = result.files.first;
    setState(() {
      _documents.add((
        docType: _newDocType,
        fileName: file.name,
        fileSize: file.size,
        mimeType: _mimeTypeForExtension(file.extension ?? ''),
        bytes: file.bytes,
      ));
    });
  }

  String _mimeTypeForExtension(String ext) {
    switch (ext.toLowerCase()) {
      case 'pdf':
        return 'application/pdf';
      case 'jpg':
      case 'jpeg':
        return 'image/jpeg';
      case 'png':
        return 'image/png';
      case 'doc':
        return 'application/msword';
      case 'docx':
        return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      default:
        return 'application/octet-stream';
    }
  }

  void _removeDocument(int idx) {
    setState(() => _documents.removeAt(idx));
  }

  Future<void> _activateOrganization(String orgId) async {
    await ref.read(authStorageProvider).setActiveOrgId(orgId);
    ref.read(activeOrgIdProvider.notifier).state = orgId;
    ref.invalidate(profileProvider);
    await ref.read(profileProvider.future);
  }

  Future<void> _handleNext() async {
    final l10n = AppLocalizations.of(context);
    setState(() => _error = null);
    final api = ref.read(apiServiceProvider);
    final permissions = ref.read(profileProvider).valueOrNull?.perms ?? const <String>[];

    if (_currentStep == 1 && _orgMode == 'create' && _createdOrgId != null) {
      try {
        await _activateOrganization(_createdOrgId!);
        _goToStep(2);
      } catch (e) {
        setState(() => _error = l10n.registrationOrganizationActivateFailed(e.toString()));
      }
      return;
    }

    if (_currentStep == 1 && _orgMode == 'create' &&
        !permissions.contains('identity:organizations:create')) {
      setState(() => _error = l10n.registrationCreatePermissionRequired);
      return;
    }
    if (_currentStep == 2 && !permissions.contains('merchant:stores:write')) {
      setState(() => _error = l10n.registrationStorePermissionRequired);
      return;
    }

    if (_currentStep == 0) {
      // Validate & update profile
      if (_fullNameCtrl.text.trim().isEmpty) {
        setState(() => _error = l10n.registrationFullNameRequired);
        return;
      }
      setState(() => _submitting = true);
      try {
        await api.updateProfile(
          fullName: _fullNameCtrl.text.trim(),
          email: _emailCtrl.text.trim().isEmpty ? null : _emailCtrl.text.trim(),
        );
        ref.invalidate(profileProvider);
        _goToStep(1);
      } catch (e) {
        setState(() => _error = l10n.registrationProfileUpdateFailed(e.toString()));
      } finally {
        if (mounted) setState(() => _submitting = false);
      }
    } else if (_currentStep == 1) {
      // Join an existing organization via invite code (short-circuits wizard)
      if (_orgMode == 'join') {
        if (_inviteCodeCtrl.text.trim().isEmpty) {
          setState(() => _error = l10n.registrationInviteCodeRequired);
          return;
        }
        setState(() => _submitting = true);
        try {
          final org = await api.joinOrganization(_inviteCodeCtrl.text.trim());
          await _activateOrganization(org.id);
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(
                content: Text(l10n.registrationJoinedOrganization(org.name)),
                backgroundColor: TaifTokens.ok,
              ),
            );
            ref.invalidate(activeStoreProvider);
        ref.invalidate(myStoresProvider);
        context.go('/home');
          }
        } catch (e) {
          setState(() => _error = l10n.registrationJoinFailed(e.toString()));
        } finally {
          if (mounted) setState(() => _submitting = false);
        }
        return;
      }
      // Validate & create organization
      if (_orgNameCtrl.text.trim().isEmpty) {
        setState(() => _error = l10n.registrationBusinessNameRequired);
        return;
      }
      setState(() => _submitting = true);
      try {
        final org = await api.createOrganization(
          name: _orgNameCtrl.text.trim(),
          type: _orgType,
          country: _country,
          legalName: _legalNameCtrl.text.trim().isEmpty
              ? null
              : _legalNameCtrl.text.trim(),
          taxId: _taxIdCtrl.text.trim().isEmpty ? null : _taxIdCtrl.text.trim(),
        );
        setState(() => _createdOrgId = org.id);
        await _activateOrganization(org.id);
        _goToStep(2);
      } catch (e) {
        setState(() => _error = l10n.registrationCreateOrganizationFailed(e.toString()));
      } finally {
        if (mounted) setState(() => _submitting = false);
      }
    } else if (_currentStep == 2) {
      // Validate & create store + optional warehouse
      if (_displayNameCtrl.text.trim().isEmpty) {
        setState(() => _error = l10n.registrationStoreNameRequired);
        return;
      }
      if (_createdOrgId == null) {
        setState(() => _error = l10n.registrationOrganizationNotCreated);
        return;
      }
      setState(() => _submitting = true);
      try {
        final store = await api.createStore(
          orgId: _createdOrgId!,
          displayName: _displayNameCtrl.text.trim(),
          description: _descriptionCtrl.text.trim().isEmpty
              ? null
              : _descriptionCtrl.text.trim(),
          currency: _currency,
          locale: _locale,
          address: _cityCtrl.text.trim().isNotEmpty
              ? {'city': _cityCtrl.text.trim()}
              : null,
        );
        setState(() => _createdStoreId = store.id);
        ref.invalidate(myStoresProvider);
        ref.invalidate(activeStoreProvider);

        // Create warehouse if provided
        if (_warehouseNameCtrl.text.trim().isNotEmpty) {
          await api.createWarehouse(
            store.id,
            name: _warehouseNameCtrl.text.trim(),
            address: _warehouseCityCtrl.text.trim().isNotEmpty
                ? {'city': _warehouseCityCtrl.text.trim()}
                : null,
            managerName: _managerNameCtrl.text.trim().isEmpty
                ? null
                : _managerNameCtrl.text.trim(),
          );
          ref.invalidate(storeWarehousesProvider(store.id));
        }
        _goToStep(3);
      } catch (e) {
        setState(() => _error = l10n.registrationCreateStoreFailed(e.toString()));
      } finally {
        if (mounted) setState(() => _submitting = false);
      }
    } else if (_currentStep == 3) {
      // Register documents
      if (_documents.isNotEmpty &&
          _createdStoreId != null &&
          _createdOrgId != null) {
        setState(() => _submitting = true);
        try {
          for (final doc in _documents) {
            await api.uploadBusinessDocument(
              orgId: _createdOrgId!,
              storeId: _createdStoreId,
              docType: doc.docType,
              fileName: doc.fileName,
              mimeType: doc.mimeType,
              fileSize: doc.fileSize,
              bytes: doc.bytes ?? const <int>[],
            );
          }
        } catch (e) {
          setState(() => _error = l10n.registrationDocumentsFailed(e.toString()));
          if (mounted) setState(() => _submitting = false);
          return;
        } finally {
          if (mounted) setState(() => _submitting = false);
        }
      }
      _goToStep(4);
    }
  }

  Future<void> _handleSubmit() async {
    final l10n = AppLocalizations.of(context);
    if (ref.read(profileProvider).valueOrNull?.hasPermission('merchant:stores:write') != true) {
      setState(() => _error = 'Your active organization does not grant merchant:stores:write.');
      return;
    }
    if (_createdStoreId == null) return;
    setState(() => _submitting = true);
    setState(() => _error = null);
    try {
      await ref.read(apiServiceProvider).submitVerification(_createdStoreId!);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content:
                Text(l10n.registrationSubmittedSuccess),
            backgroundColor: TaifTokens.ok,
          ),
        );
        context.go('/home');
      }
    } catch (e) {
      setState(() => _error = l10n.registrationSubmitFailed(e.toString()));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.merchantRegistrationTitle),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () => context.pop(),
        ),
      ),
      body: Column(
        children: [
          // Step indicator
          _stepIndicator(l10n),
          // Content
          Expanded(
            child: PageView(
              controller: _pageCtrl,
              physics: const NeverScrollableScrollPhysics(),
              children: [
                _profileStep(l10n),
                _businessStep(l10n),
                _storeStep(l10n),
                _documentsStep(l10n),
                _reviewStep(l10n),
              ],
            ),
          ),
          // Navigation
          _navBar(l10n),
        ],
      ),
    );
  }

  Widget _stepIndicator(AppLocalizations l10n) {
    final steps = _steps(l10n);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
      child: Row(
        children: List.generate(steps.length, (idx) {
          return Expanded(
            child: Container(
              margin: EdgeInsets.only(right: idx < steps.length - 1 ? 4 : 0),
              padding: const EdgeInsets.symmetric(vertical: 8),
              decoration: BoxDecoration(
                border: Border(
                  bottom: BorderSide(
                    color: idx <= _currentStep
                        ? TaifTokens.brandPrimary
                        : TaifTokens.line,
                    width: 3,
                  ),
                ),
              ),
              child: Text(
                '${idx + 1}. ${steps[idx]}',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 10,
                  fontWeight:
                      idx == _currentStep ? FontWeight.w600 : FontWeight.w400,
                  color: idx <= _currentStep
                      ? TaifTokens.brandPrimary
                      : TaifTokens.muted,
                ),
              ),
            ),
          );
        }),
      ),
    );
  }

  Widget _profileStep(AppLocalizations l10n) => ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text(
            l10n.registrationProfileIntro,
            style: TextStyle(color: TaifTokens.muted, fontSize: 13),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _fullNameCtrl,
            decoration: const InputDecoration(
              labelText: l10n.registrationFullName,
              hintText: l10n.registrationFullNameHint,
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _emailCtrl,
            decoration: const InputDecoration(
              labelText: l10n.registrationEmail,
              hintText: l10n.registrationEmailHint,
              border: OutlineInputBorder(),
            ),
            keyboardType: TextInputType.emailAddress,
          ),
          const SizedBox(height: 16),
          Consumer(builder: (_, ref, __) {
            final profile = ref.watch(profileProvider).valueOrNull;
            if (profile == null || profile.phone == null)
              return const SizedBox.shrink();
            return Container(
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: TaifTokens.ok.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(TaifTokens.radiusSm),
              ),
              child: Text(
                l10n.registrationPhoneVerified(profile.phone!),
                style: const TextStyle(color: TaifTokens.ok, fontSize: 13),
              ),
            );
          }),
        ],
      );

  Widget _businessStep(AppLocalizations l10n) => ListView(
        padding: const EdgeInsets.all(16),
        children: [
          // Create a new organization or join an existing one via invite code
          SegmentedButton<String>(
            segments: const [
              ButtonSegment(
                  value: 'create',
                  label: Text(l10n.registrationCreateNew),
                  icon: Icon(Icons.add_business)),
              ButtonSegment(
                  value: 'join',
                  label: Text(l10n.registrationJoinWithCode),
                  icon: Icon(Icons.login)),
            ],
            selected: {_orgMode},
            onSelectionChanged: (s) => setState(() => _orgMode = s.first),
          ),
          const SizedBox(height: 16),
          if (_orgMode == 'join') ...[
            const Text(
              l10n.registrationInviteInstructions,
              style: TextStyle(color: TaifTokens.muted, fontSize: 13),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _inviteCodeCtrl,
              textCapitalization: TextCapitalization.characters,
              maxLength: 12,
              decoration: const InputDecoration(
                labelText: l10n.registrationInviteCode,
                hintText: 'A1B2C3D4E5',
                border: OutlineInputBorder(),
              ),
            ),
          ] else ...[
            const Text(
              l10n.registrationBusinessInstructions,
              style: TextStyle(color: TaifTokens.muted, fontSize: 13),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _orgNameCtrl,
              decoration: const InputDecoration(
                labelText: l10n.registrationBusinessName,
                hintText: l10n.registrationBusinessNameHint,
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _legalNameCtrl,
              decoration: const InputDecoration(
                labelText: l10n.registrationLegalName,
                hintText: l10n.registrationLegalNameHint,
                border: OutlineInputBorder(),
              ),
            ),
            const SizedBox(height: 16),
            DropdownButtonFormField<String>(
              initialValue: _orgType,
              decoration: const InputDecoration(
                labelText: l10n.registrationBusinessType,
                border: OutlineInputBorder(),
              ),
              items: _orgTypes
                  .map((t) => DropdownMenuItem(value: t, child: Text(_orgTypeLabel(t, l10n))))
                  .toList(),
              onChanged: (v) {
                if (v != null) setState(() => _orgType = v);
              },
            ),
            const SizedBox(height: 16),
            DropdownButtonFormField<String>(
              initialValue: _country,
              decoration: const InputDecoration(
                labelText: l10n.registrationCountry,
                border: OutlineInputBorder(),
              ),
              items: countryOptions
                  .map((c) => DropdownMenuItem(value: c.code, child: Text(c.name)))
                  .toList(),
              onChanged: (v) {
                if (v != null) setState(() => _country = v);
              },
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _taxIdCtrl,
              decoration: const InputDecoration(
                labelText: l10n.registrationTaxId,
                hintText: l10n.registrationOptional,
                border: OutlineInputBorder(),
              ),
            ),
          ],
        ],
      );

  Widget _storeStep(AppLocalizations l10n) => ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text(
            l10n.registrationStoreInstructions,
            style: TextStyle(color: TaifTokens.muted, fontSize: 13),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _displayNameCtrl,
            decoration: const InputDecoration(
              labelText: l10n.registrationStoreName,
              hintText: l10n.registrationStoreNameHint,
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _descriptionCtrl,
            decoration: const InputDecoration(
              labelText: l10n.registrationDescription,
              hintText: l10n.registrationDescriptionHint,
              border: OutlineInputBorder(),
            ),
            maxLines: 3,
          ),
          const SizedBox(height: 16),
          Row(children: [
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: _currency,
                decoration: const InputDecoration(
                  labelText: l10n.registrationCurrency,
                  border: OutlineInputBorder(),
                ),
                items: currencyOptions
                    .map((c) => DropdownMenuItem(value: c.code, child: Text(c.label)))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => _currency = v);
                },
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: DropdownButtonFormField<String>(
                initialValue: _locale,
                decoration: const InputDecoration(
                  labelText: l10n.registrationLocale,
                  border: OutlineInputBorder(),
                ),
                items: const [
                  DropdownMenuItem(value: 'ar', child: Text(l10n.arabic)),
                  DropdownMenuItem(value: 'en', child: Text(l10n.english)),
                ],
                onChanged: (v) {
                  if (v != null) setState(() => _locale = v);
                },
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: TextField(
                controller: _cityCtrl,
                decoration: const InputDecoration(
                  labelText: l10n.registrationCity,
                  hintText: 'e.g. Riyadh',
                  border: OutlineInputBorder(),
                ),
              ),
            ),
          ]),
          const SizedBox(height: 24),
          const Divider(),
          const SizedBox(height: 8),
          const Text(
            l10n.registrationAddWarehouseOptional,
            style: TextStyle(color: TaifTokens.muted, fontSize: 13),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _warehouseNameCtrl,
            decoration: const InputDecoration(
              labelText: l10n.registrationWarehouseName,
              hintText: l10n.registrationWarehouseNameHint,
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _warehouseCityCtrl,
            decoration: const InputDecoration(
              labelText: 'City',
              hintText: l10n.registrationWarehouseCityHint,
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 16),
          TextField(
            controller: _managerNameCtrl,
            decoration: const InputDecoration(
              labelText: l10n.registrationManagerName,
              hintText: 'Optional',
              border: OutlineInputBorder(),
            ),
          ),
        ],
      );

  Widget _documentsStep(AppLocalizations l10n) => ListView(
        padding: const EdgeInsets.all(16),
        children: [
          const Text(
            l10n.registrationUploadDocuments,
            style: TextStyle(color: TaifTokens.muted, fontSize: 13),
          ),
          const SizedBox(height: 16),
          if (_documents.isNotEmpty) ...[
            ..._documents.asMap().entries.map((entry) => Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    leading: const Icon(Icons.description,
                        color: TaifTokens.brandPrimary),
                    title: Text(
                      _docTypeLabel(entry.value.docType, l10n),
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    subtitle: Text(
                        '${entry.value.fileName} (${(entry.value.fileSize / 1024).toStringAsFixed(1)} KB)'),
                    trailing: IconButton(
                      icon: const Icon(Icons.close, color: TaifTokens.err),
                      onPressed: () => _removeDocument(entry.key),
                    ),
                  ),
                )),
            const SizedBox(height: 16),
          ],
          DropdownButtonFormField<String>(
            initialValue: _newDocType,
            decoration: const InputDecoration(
              labelText: l10n.registrationDocumentType,
              border: OutlineInputBorder(),
            ),
            items: _docTypes
                .map((d) => DropdownMenuItem(value: d, child: Text(_docTypeLabel(d, l10n))))
                .toList(),
            onChanged: (v) {
              if (v != null) setState(() => _newDocType = v);
            },
          ),
          const SizedBox(height: 16),
          OutlinedButton.icon(
            onPressed: _pickAndAddDocument,
            icon: const Icon(Icons.attach_file),
            label: Text(l10n.registrationChooseFile),
            style: OutlinedButton.styleFrom(
              foregroundColor: TaifTokens.brandPrimary,
              side: const BorderSide(color: TaifTokens.brandPrimary),
              padding: const EdgeInsets.symmetric(vertical: 14),
            ),
          ),
        ],
      );

  Widget _reviewStep(AppLocalizations l10n) {
    final orgTypeLabel = _orgTypeLabel(_orgType, l10n);
    final countryLabel = countryOptions.firstWhere((c) => c.code == _country).name;

    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Text(l10n.registrationSummary,
            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
        const SizedBox(height: 12),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(children: [
              _summaryRow(l10n.registrationYourName, _fullNameCtrl.text.trim()),
              if (_emailCtrl.text.trim().isNotEmpty)
                _summaryRow(l10n.registrationEmailSummary, _emailCtrl.text.trim()),
              const Divider(height: 16),
              _summaryRow(l10n.registrationBusiness, _orgNameCtrl.text.trim()),
              if (_legalNameCtrl.text.trim().isNotEmpty)
                _summaryRow(l10n.registrationLegalName, _legalNameCtrl.text.trim()),
              _summaryRow(l10n.registrationType, orgTypeLabel),
              _summaryRow(l10n.registrationCountry, countryLabel),
              if (_taxIdCtrl.text.trim().isNotEmpty)
                _summaryRow(l10n.registrationTaxId, _taxIdCtrl.text.trim()),
              const Divider(height: 16),
              _summaryRow(l10n.registrationStore, _displayNameCtrl.text.trim()),
              _summaryRow(l10n.registrationCurrency, _currency),
              _summaryRow('Locale', _locale == 'ar' ? l10n.arabic : l10n.english),
              if (_cityCtrl.text.trim().isNotEmpty)
                _summaryRow(l10n.registrationCity, _cityCtrl.text.trim()),
              if (_warehouseNameCtrl.text.trim().isNotEmpty)
                _summaryRow(l10n.registrationWarehouseName, _warehouseNameCtrl.text.trim()),
              _summaryRow(
                  l10n.registrationDocuments,
                  _documents.isNotEmpty
                      ? l10n.registrationDocumentsFileSummary(_documents.length.toString(), (_documents.fold<int>(0, (s, d) => s + d.fileSize) / 1024).toStringAsFixed(1))
                      : l10n.registrationDocumentsNone),
            ]),
          ),
        ),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: TaifTokens.info.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(TaifTokens.radiusSm),
          ),
          child: const Text(
            l10n.registrationSubmissionNotice,
            style: TextStyle(fontSize: 13, color: TaifTokens.info),
          ),
        ),
      ],
    );
  }

  Widget _summaryRow(String label, String value) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(label,
                style: const TextStyle(color: TaifTokens.muted, fontSize: 14)),
            Text(value,
                style:
                    const TextStyle(fontSize: 14, fontWeight: FontWeight.w500)),
          ],
        ),
      );

  Widget _navBar(AppLocalizations l10n) {
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: const BoxDecoration(
        color: TaifTokens.surface,
        border: Border(top: BorderSide(color: TaifTokens.line)),
      ),
      child: SafeArea(
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            if (_currentStep > 0)
              OutlinedButton(
                onPressed:
                    _submitting ? null : () => _goToStep(_currentStep - 1),
                child: Text(l10n.registrationPrevious),
              )
            else
              const SizedBox.shrink(),
            if (_error != null)
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 8),
                  child: Text(_error!,
                      style:
                          const TextStyle(color: TaifTokens.err, fontSize: 12),
                      textAlign: TextAlign.center,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis),
                ),
              )
            else
              const SizedBox.shrink(),
            if (_currentStep < 4)
              ElevatedButton(
                onPressed: _submitting ? null : _handleNext,
                style: ElevatedButton.styleFrom(
                    backgroundColor: TaifTokens.brandPrimary),
                child: Text(_submitting
                    ? l10n.registrationProcessing
                    : (_currentStep == 1 && _orgMode == 'join'
                        ? l10n.registrationJoin
                        : l10n.registrationNext)),
              )
            else
              ElevatedButton(
                onPressed: _submitting ? null : _handleSubmit,
                style: ElevatedButton.styleFrom(backgroundColor: TaifTokens.ok),
                child: Text(
                    _submitting ? l10n.registrationSubmitting : l10n.registrationSubmitVerification),
              ),
          ],
        ),
      ),
    );
  }
}
