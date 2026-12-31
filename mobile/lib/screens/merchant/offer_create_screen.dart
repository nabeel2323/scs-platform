import 'package:flutter/material.dart';
import '../../core/reference_data.dart';
import '../../l10n/app_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme.dart';
import '../../models/models.dart';
import '../../providers/providers.dart';
import '../../services/api_service.dart';
import '../../widgets/app_widgets.dart';
import '../../widgets/common_widgets.dart';

/// Multi-step wizard for creating a new merchant offer.
///
/// Steps: 1) Select product → 2) Select variant (optional) → 3) Set pricing →
/// 4) Set terms (MOQ, lead time) → 5) Review & submit.
///
/// Route: `/merchant/offers/new`. On success, pops back to the offers list and
/// invalidates the list provider so the new offer appears immediately.
class OfferCreateScreen extends ConsumerStatefulWidget {
  const OfferCreateScreen({super.key});
  @override
  ConsumerState<OfferCreateScreen> createState() => _OfferCreateScreenState();
}

class _OfferCreateScreenState extends ConsumerState<OfferCreateScreen> {
  final _pageCtrl = PageController();
  int _step = 0;

  // Step 1 — product
  String _productSearch = '';
  Product? _selectedProduct;
  bool _searchCanonical = false;
  List<CanonicalProduct> _canonicalResults = [];
  CanonicalProduct? _selectedCanonicalProduct;
  bool _canonicalLoading = false;

  // Step 2 — variant
  String? _selectedVariantId;

  // Step 3 — pricing
  final _priceCtrl = TextEditingController();
  final _compareAtCtrl = TextEditingController();
  String _currency = 'SAR';
  String? _selectedPriceListId;

  // Step 4 — terms
  final _moqCtrl = TextEditingController(text: '1');
  final _orderIncrementCtrl = TextEditingController();
  final _leadTimeCtrl = TextEditingController();

  bool _submitting = false;

  @override
  void dispose() {
    _pageCtrl.dispose();
    _priceCtrl.dispose();
    _compareAtCtrl.dispose();
    _moqCtrl.dispose();
    _orderIncrementCtrl.dispose();
    _leadTimeCtrl.dispose();
    super.dispose();
  }

  void _goTo(int step) {
    _pageCtrl.animateToPage(step,
        duration: const Duration(milliseconds: 250), curve: Curves.easeInOut);
    setState(() => _step = step);
  }

  bool _canNext() {
    switch (_step) {
      case 0:
        return _selectedProduct != null || _selectedCanonicalProduct != null;
      case 1:
        return true; // variant is optional
      case 2:
        return (_selectedPriceListId != null && _selectedVariantId != null) || double.tryParse(_priceCtrl.text) != null;
      case 3:
        final moq = int.tryParse(_moqCtrl.text);
        final incrementText = _orderIncrementCtrl.text.trim();
        final increment = incrementText.isEmpty ? null : int.tryParse(incrementText);
        return moq != null && moq >= 1 &&
            (incrementText.isEmpty || (increment != null && increment >= 1));
      case 4:
        return true;
      default:
        return false;
    }
  }

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context)!;
    final storeAsync = ref.watch(activeStoreProvider);

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.createOffer),
        actions: [
          TextButton(
            onPressed: _submitting ? null : () => context.pop(),
            child:
                Text(l10n.cancel, style: const TextStyle(color: TaifTokens.muted)),
          ),
        ],
      ),
      body: storeAsync.when(
        loading: () => const LoadingSpinner(),
        error: (e, _) => AppErrorState(
          title: l10n.offerCouldNotLoadStore,
          message: ApiService.errorMessage(e),
        ),
        data: (store) {
          if (store == null) {
            return EmptyState(
              title: l10n.noStore,
              description: l10n.offerRegisterStoreFirst,
              icon: Icons.storefront_outlined,
            );
          }
          return Column(children: [
            // Step indicator
            _stepIndicator(),
            // Page content
            Expanded(
              child: PageView(
                controller: _pageCtrl,
                physics: const NeverScrollableScrollPhysics(),
                children: [
                  _stepProduct(store),
                  _stepVariant(store),
                  _stepPricing(store),
                  _stepTerms(),
                  _stepReview(store),
                ],
              ),
            ),
            // Navigation bar
            _navBar(),
          ]);
        },
      ),
    );
  }

  // ── Step Indicator ──────────────────────────────────────────────

  Widget _stepIndicator() {
    final l10n = AppLocalizations.of(context)!;
    final stepLabels = [l10n.offerStepProduct, l10n.offerStepVariant, l10n.offerStepPricing, l10n.offerStepTerms, l10n.offerStepReview];
    return Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
        decoration: const BoxDecoration(
          color: TaifTokens.surface,
          border: Border(bottom: BorderSide(color: TaifTokens.line)),
        ),
        child: Row(children: [
          for (int i = 0; i < stepLabels.length; i++) ...[
            if (i > 0)
              Expanded(
                child: Container(
                  height: 2,
                  color: i <= _step ? TaifTokens.brandPrimary : TaifTokens.line,
                ),
              ),
            _stepDot(i),
          ],
        ]),
      );
  }

  Widget _stepDot(int i) {
    final l10n = AppLocalizations.of(context)!;
    final stepLabels = [l10n.offerStepProduct, l10n.offerStepVariant, l10n.offerStepPricing, l10n.offerStepTerms, l10n.offerStepReview];
    final active = i == _step;
    final done = i < _step;
    return Column(mainAxisSize: MainAxisSize.min, children: [
      Container(
        width: 28,
        height: 28,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: done
              ? TaifTokens.brandPrimary
              : active
                  ? TaifTokens.brandPrimary
                  : TaifTokens.line,
        ),
        child: Center(
          child: done
              ? const Icon(Icons.check, size: 14, color: Colors.white)
              : Text('${i + 1}',
                  style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: active || done ? Colors.white : TaifTokens.muted)),
        ),
      ),
      const SizedBox(height: 4),
      Text(stepLabels[i],
          style: TextStyle(
              fontSize: 10,
              fontWeight: active ? FontWeight.w700 : FontWeight.w500,
              color: active ? TaifTokens.brandPrimary : TaifTokens.muted)),
    ]);
  }

  // ── Step 1: Product ─────────────────────────────────────────────

  Future<void> _doCanonicalSearch(String storeId) async {
    setState(() => _canonicalLoading = true);
    try {
      final result = await ref.read(apiServiceProvider).searchCanonicalCatalog(
            search:
                _productSearch.trim().isEmpty ? null : _productSearch.trim(),
          );
      if (mounted) setState(() => _canonicalResults = result.items);
    } catch (_) {
      if (mounted) setState(() => _canonicalResults = []);
    } finally {
      if (mounted) setState(() => _canonicalLoading = false);
    }
  }

  Widget _stepProduct(Store store) {
    final l10n = AppLocalizations.of(context)!;
    final productsAsync = ref.watch(storeProductsProvider(store.id));
    return productsAsync.when(
      loading: () => const LoadingSpinner(),
      error: (e, _) => AppErrorState(
        title: l10n.offerCouldNotLoadProducts,
        message: ApiService.errorMessage(e),
        onRetry: () => ref.invalidate(storeProductsProvider(store.id)),
      ),
      data: (products) {
        final q = _productSearch.trim().toLowerCase();
        final filtered = q.isEmpty
            ? products
            : products
                .where((p) =>
                    p.title.toLowerCase().contains(q) ||
                    (p.description?.toLowerCase().contains(q) ?? false))
                .toList();

        return Column(children: [
          // Toggle between store products and canonical search
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
            child: Row(children: [
              Expanded(
                child: ChoiceChip(
                  label:
                      Text(l10n.myProducts, style: const TextStyle(fontSize: 12)),
                  selected: !_searchCanonical,
                  onSelected: (v) {
                    if (v) setState(() => _searchCanonical = false);
                  },
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: ChoiceChip(
                  label: Text(l10n.searchCanonical, style: const TextStyle(fontSize: 12)),
                  selected: _searchCanonical,
                  onSelected: (v) {
                    if (v) {
                      setState(() => _searchCanonical = true);
                      _doCanonicalSearch(store.id);
                    }
                  },
                ),
              ),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: TextField(
              onChanged: (v) {
                setState(() => _productSearch = v);
                if (_searchCanonical) _doCanonicalSearch(store.id);
              },
              decoration: InputDecoration(
                hintText: _searchCanonical
                    ? l10n.searchCanonicalCatalog
                    : l10n.searchProducts,
                prefixIcon: const Icon(Icons.search),
                isDense: true,
                border: const OutlineInputBorder(),
              ),
            ),
          ),
          if (_searchCanonical)
            _canonicalProductList(store)
          else if (products.isEmpty)
            Expanded(
              child: EmptyState(
                title: l10n.noProducts,
                description:
                    l10n.offerAddProductsBeforeCreating,
                icon: Icons.inventory_2_outlined,
              ),
            )
          else
            Expanded(
              child: filtered.isEmpty
                  ? EmptyState(
                      title: l10n.noMatches,
                      description: l10n.tryDifferentSearchTerm,
                      icon: Icons.search_off)
                  : ListView.builder(
                      padding: const EdgeInsets.symmetric(horizontal: 16),
                      itemCount: filtered.length,
                      itemBuilder: (_, i) {
                        final p = filtered[i];
                        final selected = _selectedProduct?.id == p.id;
                        return Card(
                          margin: const EdgeInsets.only(bottom: 6),
                          shape: RoundedRectangleBorder(
                            borderRadius:
                                BorderRadius.circular(TaifTokens.radiusMd),
                            side: BorderSide(
                              color: selected
                                  ? TaifTokens.brandPrimary
                                  : TaifTokens.line,
                              width: selected ? 2 : 1,
                            ),
                          ),
                          child: ListTile(
                            leading: AppNetworkImage(
                              url: p.imageUrl,
                              width: 44,
                              height: 44,
                              radius: 6,
                            ),
                            title: Text(p.title,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(
                                    fontWeight: FontWeight.w600, fontSize: 14)),
                            subtitle: Text(
                                '${l10n.moqLabel}: ${p.moq}${p.priceLabel.isNotEmpty ? ' · ${p.priceLabel}' : ''}',
                                style: const TextStyle(
                                    fontSize: 12, color: TaifTokens.muted)),
                            trailing: selected
                                ? const Icon(Icons.check_circle,
                                    color: TaifTokens.brandPrimary)
                                : null,
                            onTap: () => setState(() {
                              _selectedProduct = p;
                              _selectedVariantId = null;
                              _selectedPriceListId = null;
                            }),
                          ),
                        );
                      },
                    ),
            ),
        ]);
      },
    );
  }

  Widget _canonicalProductList(Store store) {
    final l10n = AppLocalizations.of(context)!;
    if (_canonicalLoading) return const Expanded(child: LoadingSpinner());
    if (_canonicalResults.isEmpty) {
      return const Expanded(
        child: EmptyState(
          title: l10n.offerNoCanonicalProducts,
          description: l10n.tryDifferentSearchTerm,
          icon: Icons.search_off,
        ),
      );
    }
    return Expanded(
      child: ListView.builder(
        padding: const EdgeInsets.symmetric(horizontal: 16),
        itemCount: _canonicalResults.length,
        itemBuilder: (_, i) {
          final p = _canonicalResults[i];
          final selected = _selectedCanonicalProduct?.id == p.id;
          return Card(
            margin: const EdgeInsets.only(bottom: 6),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(TaifTokens.radiusMd),
              side: BorderSide(
                color: selected ? TaifTokens.brandPrimary : TaifTokens.line,
                width: selected ? 2 : 1,
              ),
            ),
            child: ListTile(
              title: Text(p.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                      fontWeight: FontWeight.w600, fontSize: 14)),
              subtitle: Text(
                [
                  if (p.brandName != null) '${l10n.brand}: ${p.brandName}',
                  l10n.offerVariantCount(p.variantCount),
                  l10n.offerActiveCount(p.activeOfferCount),
                ].join(' · '),
                style: const TextStyle(fontSize: 12, color: TaifTokens.muted),
              ),
              trailing: selected
                  ? const Icon(Icons.check_circle,
                      color: TaifTokens.brandPrimary)
                  : null,
              onTap: () {
                setState(() {
                  _selectedCanonicalProduct = p;
                  // Create a synthetic Product for downstream compatibility
                  _selectedVariantId = null;
                  _selectedPriceListId = null;
                  _selectedProduct = Product(
                    id: p.id,
                    storeId: '',
                    slug: p.slug,
                    title: p.title,
                    titleAr: p.titleAr,
                    status: p.status,
                    isAvailable: true,
                    moq: 1,
                    createdAt: '',
                    categoryId: p.categoryId,
                    brandId: p.brandId,
                  );
                });
              },
            ),
          );
        },
      ),
    );
  }

  // ── Step 2: Variant ─────────────────────────────────────────────

  Widget _stepVariant(Store store) {
    final l10n = AppLocalizations.of(context)!;
    if (_selectedProduct == null) {
      return EmptyState(
          title: l10n.offerNoProductSelected,
          description: l10n.offerSelectProductFirst);
    }
    final variantsAsync =
        ref.watch(productVariantsProvider(_selectedProduct!.id));
    return variantsAsync.when(
      loading: () => const LoadingSpinner(),
      error: (e, _) => AppErrorState(
        title: l10n.offerCouldNotLoadVariants,
        message: ApiService.errorMessage(e),
      ),
      data: (variants) {
        if (variants.isEmpty) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(32),
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                const Icon(Icons.inventory_2_outlined,
                    size: 48, color: TaifTokens.muted),
                const SizedBox(height: 12),
                Text(l10n.noVariants,
                    style:
                        TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
                const SizedBox(height: 6),
                const Text(
                    l10n.offerNoVariantsDescription,
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 13, color: TaifTokens.muted)),
                const SizedBox(height: 16),
                AppButton(
                  label: l10n.continueLabel,
                  variant: AppButtonVariant.primary,
                  onPressed: () => _goTo(2),
                ),
              ]),
            ),
          );
        }
        return Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            child: Row(children: [
              const Expanded(
                child: Text(l10n.offerSelectVariantOptional,
                    style:
                        TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
              ),
              TextButton(
                onPressed: () => setState(() {
                  _selectedVariantId = null;
                  _selectedPriceListId = null;
                }),
                child: Text(l10n.skip),
              ),
            ]),
          ),
          Expanded(
            child: ListView.builder(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              itemCount: variants.length,
              itemBuilder: (_, i) {
                final v = variants[i];
                final selected = _selectedVariantId == v.id;
                return Card(
                  margin: const EdgeInsets.only(bottom: 6),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(TaifTokens.radiusMd),
                    side: BorderSide(
                      color:
                          selected ? TaifTokens.brandPrimary : TaifTokens.line,
                      width: selected ? 2 : 1,
                    ),
                  ),
                  child: ListTile(
                    title: Text(v.title ?? v.sku,
                        style: const TextStyle(
                            fontWeight: FontWeight.w600, fontSize: 14)),
                    subtitle: Text(
                        '${l10n.sku}: ${v.sku}${v.title != null ? ' · ${v.title}' : ''}',
                        style: const TextStyle(
                            fontSize: 12, color: TaifTokens.muted)),
                    trailing: selected
                        ? const Icon(Icons.check_circle,
                            color: TaifTokens.brandPrimary)
                        : null,
                    onTap: () => setState(() {
                      _selectedVariantId = v.id;
                      _selectedPriceListId = null;
                    }),
                  ),
                );
              },
            ),
          ),
        ]);
      },
    );
  }

  // ── Step 3: Pricing ─────────────────────────────────────────────

  Widget _stepPricing(Store store) {
    final l10n = AppLocalizations.of(context)!;
    final priceListsAsync = ref.watch(merchantPriceListsProvider);
    final currencyMismatch =
        store.currency.isNotEmpty && store.currency != _currency;
    return ListView(padding: const EdgeInsets.all(16), children: [
      Text(l10n.offerSetPricing,
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
      const SizedBox(height: 16),
      if (currencyMismatch)
        Container(
          padding: const EdgeInsets.all(12),
          margin: const EdgeInsets.only(bottom: 12),
          decoration: BoxDecoration(
            color: TaifTokens.err.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(TaifTokens.radiusMd),
            border: Border.all(color: TaifTokens.err.withValues(alpha: 0.3)),
          ),
          child: Row(children: [
            const Icon(Icons.warning_amber_rounded,
                size: 18, color: TaifTokens.err),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                l10n.offerCurrencyMismatch(store.currency, _currency),
                style: const TextStyle(fontSize: 12, color: TaifTokens.err),
              ),
            ),
          ]),
        ),
      AppTextField(
        label: l10n.basePrice,
        hint: '0.00',
        prefixIcon: Icons.attach_money,
        keyboardType: const TextInputType.numberWithOptions(decimal: true),
        controller: _priceCtrl,
      ),
      const SizedBox(height: 12),
      AppTextField(
        label: l10n.offerCompareAtOptional,
        hint: l10n.offerOriginalPriceHint,
        prefixIcon: Icons.price_change,
        keyboardType: const TextInputType.numberWithOptions(decimal: true),
        controller: _compareAtCtrl,
      ),
      const SizedBox(height: 16),
      Text(l10n.currencyLabel,
          style: TextStyle(fontSize: 13, color: TaifTokens.muted)),
      const SizedBox(height: 6),
      DropdownButtonFormField<String>(
        initialValue: _currency,
        decoration: const InputDecoration(
          prefixIcon: Icon(Icons.currency_exchange),
        ),
        items: currencyOptions
            .map((currency) => DropdownMenuItem(
                  value: currency.code,
                  child: Text(currency.label),
                ))
            .toList(),
        onChanged: _selectedPriceListId != null
            ? null
            : (v) {
                if (v != null) setState(() => _currency = v);
              },
      ),
      const SizedBox(height: 20),
      Text(l10n.offerPriceListOptional,
          style: TextStyle(fontSize: 13, color: TaifTokens.muted)),
      const SizedBox(height: 6),
      priceListsAsync.when(
        loading: () => const LinearProgressIndicator(),
        error: (e, _) => Text(
          '${l10n.offerPriceListsUnavailable}: ${ApiService.errorMessage(e)}',
          style: const TextStyle(fontSize: 12, color: TaifTokens.err),
        ),
        data: (lists) => DropdownButtonFormField<String?>(
          initialValue: _selectedPriceListId,
          isExpanded: true,
          decoration: const InputDecoration(
            prefixIcon: Icon(Icons.price_change_outlined),
          ),
          items: [
            const DropdownMenuItem<String?>(
              value: null,
              child: Text(l10n.offerUseBasePriceOnly),
            ),
            ...lists.where((list) => list.isActive).map((list) => DropdownMenuItem<String?>(
              value: list.id,
              child: Text('${list.name} · ${list.currency}'),
            )),
          ],
          onChanged: _selectedVariantId == null ? null : (id) {
            final selected = lists.where((list) => list.id == id).toList();
            setState(() {
              _selectedPriceListId = id;
              if (selected.isNotEmpty) _currency = selected.first.currency;
            });
          },
        ),
      ),
      const SizedBox(height: 8),
      Text(
        l10n.offerPriceListVariantGuidance,
        style: TextStyle(fontSize: 12, color: TaifTokens.muted),
      ),
    ]);
  }

  // ── Step 4: Terms ───────────────────────────────────────────────

  Widget _stepTerms() {
    final l10n = AppLocalizations.of(context)!;
    return ListView(padding: const EdgeInsets.all(16), children: [
        Text(l10n.offerSetCommercialTerms,
            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
        const SizedBox(height: 16),
        AppTextField(
          label: l10n.moqLabel,
          hint: '1',
          prefixIcon: Icons.confirmation_number_outlined,
          keyboardType: TextInputType.number,
          controller: _moqCtrl,
        ),
        const SizedBox(height: 12),
        AppTextField(
          label: l10n.offerOrderIncrementOptional,
          hint: l10n.offerOrderIncrementHint,
          prefixIcon: Icons.format_list_numbered,
          keyboardType: TextInputType.number,
          controller: _orderIncrementCtrl,
        ),
        const SizedBox(height: 12),
        AppTextField(
          label: l10n.offerLeadTimeOptional,
          hint: l10n.offerLeadTimeHint,
          prefixIcon: Icons.schedule,
          keyboardType: TextInputType.number,
          controller: _leadTimeCtrl,
        ),
      ]);
  }

  // ── Step 5: Review ──────────────────────────────────────────────

  Widget _stepReview(Store store) {
    final l10n = AppLocalizations.of(context)!;
    final selectedPriceLists = ref.watch(merchantPriceListsProvider).valueOrNull ?? <PriceList>[];
    final selectedPriceList = selectedPriceLists.where((list) => list.id == _selectedPriceListId).toList();
    final price = double.tryParse(_priceCtrl.text);
    final compareAt = double.tryParse(_compareAtCtrl.text);
    final moq = int.tryParse(_moqCtrl.text) ?? 1;
    final orderIncrement = int.tryParse(_orderIncrementCtrl.text);
    final lead = int.tryParse(_leadTimeCtrl.text);
    final priceMinor = price != null ? (price * 100).round() : null;
    final compareMinor = compareAt != null ? (compareAt * 100).round() : null;

    return ListView(padding: const EdgeInsets.all(16), children: [
      Text(l10n.offerReview,
          style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600)),
      const SizedBox(height: 16),
      _reviewSection(l10n.product.toUpperCase(), [
        _reviewRow(l10n.product, _selectedProduct?.title ?? '—'),
        if (_selectedVariantId != null) ...[
          _reviewRow(l10n.offerVariantSku,
              _resolveVariantSku() ?? _selectedVariantId!.substring(0, 8)),
        ],
      ]),
      const SizedBox(height: 12),
      _reviewSection(l10n.pricing.toUpperCase(), [
        _reviewRow(l10n.basePrice,
            priceMinor != null ? formatMinor(priceMinor, _currency) : (_selectedPriceListId != null ? l10n.offerPriceListTiers : '—')),
        if (selectedPriceList.isNotEmpty)
          _reviewRow(l10n.offerPriceList, selectedPriceList.first.name),
        if (compareMinor != null && compareMinor > 0)
          _reviewRow(l10n.offerCompareAt, formatMinor(compareMinor, _currency)),
        _reviewRow(l10n.currencyLabel, _currency),
      ]),
      const SizedBox(height: 12),
      _reviewSection(l10n.offerTerms.toUpperCase(), [
        _reviewRow(l10n.moqLabel, '$moq'),
        if (orderIncrement != null) _reviewRow(l10n.offerOrderIncrement, '$orderIncrement'),
        if (lead != null) _reviewRow(l10n.offerLeadTime, l10n.offerDays(lead)),
      ]),
      if (_submitting)
        const Padding(
          padding: EdgeInsets.only(top: 20),
          child: Center(child: CircularProgressIndicator()),
        ),
    ]);
  }

  /// Look up the selected variant's SKU from the productVariants provider.
  String? _resolveVariantSku() {
    if (_selectedProduct == null || _selectedVariantId == null) return null;
    final variantsAsync =
        ref.read(productVariantsProvider(_selectedProduct!.id));
    return variantsAsync.whenOrNull(
      data: (variants) {
        final v = variants.where((v) => v.id == _selectedVariantId).toList();
        return v.isNotEmpty ? v.first.sku : null;
      },
    );
  }

  Widget _reviewSection(String title, List<Widget> rows) => Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: TaifTokens.surface,
          borderRadius: BorderRadius.circular(TaifTokens.radiusMd),
          border: Border.all(color: TaifTokens.line),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title,
                style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: TaifTokens.muted,
                    letterSpacing: 0.4)),
            const SizedBox(height: 10),
            ...rows,
          ],
        ),
      );

  Widget _reviewRow(String label, String value) => Padding(
        padding: const EdgeInsets.only(bottom: 6),
        child: Row(children: [
          Expanded(
            flex: 2,
            child: Text(label,
                style: const TextStyle(fontSize: 13, color: TaifTokens.muted)),
          ),
          Expanded(
            flex: 3,
            child: Text(value,
                textAlign: TextAlign.right,
                style:
                    const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
          ),
        ]),
      );

  // ── Navigation Bar ──────────────────────────────────────────────

  Widget _navBar() {
    final l10n = AppLocalizations.of(context)!;
    final isLast = _step == 4;
    final canNext = _canNext();
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 16),
      decoration: const BoxDecoration(
        color: TaifTokens.surface,
        border: Border(top: BorderSide(color: TaifTokens.line)),
      ),
      child: Row(children: [
        if (_step > 0)
          AppButton(
            label: l10n.back,
            variant: AppButtonVariant.ghost,
            icon: Icons.arrow_back,
            onPressed: _submitting ? null : () => _goTo(_step - 1),
          )
        else
          const Spacer(),
        const Spacer(),
        AppButton(
          label: isLast ? l10n.createOffer : l10n.next,
          variant: AppButtonVariant.primary,
          icon: isLast ? Icons.check : Icons.arrow_forward,
          loading: _submitting,
          onPressed: (!canNext || _submitting) ? null : () => _handleNext(),
        ),
      ]),
    );
  }

  Future<void> _handleNext() async {
    if (_step < 4) {
      _goTo(_step + 1);
      return;
    }
    // Final step — submit.
    await _submit();
  }

  Future<void> _submit() async {
    final l10n = AppLocalizations.of(context)!;
    if (ref.read(profileProvider).valueOrNull?.hasPermission('catalog:offers:write') != true) return;
    final store = ref.read(activeStoreProvider).valueOrNull;
    if (store == null || _selectedProduct == null) return;

    final price = double.tryParse(_priceCtrl.text);
    final moq = int.tryParse(_moqCtrl.text) ?? 1;
    final orderIncrement = int.tryParse(_orderIncrementCtrl.text);
    final lead = int.tryParse(_leadTimeCtrl.text);
    final priceMinor = price != null ? (price * 100).round() : null;

    setState(() => _submitting = true);
    try {
      final api = ref.read(apiServiceProvider);
      if (_selectedPriceListId != null) {
        if (_selectedVariantId == null) {
          throw StateError(l10n.offerSelectVariantBeforePriceList);
        }
        final tiers = await api.fetchPriceListTiers(_selectedPriceListId!);
        if (!tiers.any((tier) =>
            tier.variantId == _selectedVariantId &&
            tier.minQty <= moq &&
            (tier.maxQty == null || moq < tier.maxQty!))) {
          throw StateError(l10n.offerPriceListNoMatchingTier);
        }
      }
      final offer = await api.createMerchantOffer(
            storeId: store.id,
            productId: _selectedProduct!.id,
            variantId: _selectedVariantId,
            basePriceMinor: priceMinor,
            currency: _currency,
            moq: moq,
            orderIncrement: orderIncrement,
            leadTimeDays: lead,
            priceListId: _selectedPriceListId,
          );
      // Invalidate the offers list so the new offer appears.
      ref.invalidate(merchantOffersProvider);
      ref.invalidate(merchantOfferAnalyticsProvider);
      if (mounted) {
        final statusLabel = switch (offer.status.toUpperCase()) {
          'DRAFT' => l10n.offerStatusDraft,
          'PROPOSED' => l10n.offerStatusProposed,
          'ACTIVE' => l10n.offerStatusActive,
          'SUSPENDED' => l10n.offerStatusSuspended,
          'REJECTED' => l10n.offerStatusRejected,
          'WITHDRAWN' => l10n.offerStatusWithdrawn,
          _ => offer.status,
        };
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
              content: Text(l10n.offerCreated(statusLabel)),
              backgroundColor: TaifTokens.ok),
        );
        context.pop();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(ApiService.errorMessage(e)),
            backgroundColor: TaifTokens.err,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }
}
