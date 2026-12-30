import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../core/theme.dart';
import '../../l10n/app_localizations.dart';
import '../../models/models.dart';
import '../../providers/providers.dart';
import '../../services/api_service.dart';
import '../../widgets/app_widgets.dart';
import '../../widgets/common_widgets.dart';

/// PHASE COS-15: Enhanced merchant catalog with search, status filter,
/// image thumbnails, price display, and variant counts.
class MerchantCatalogScreen extends ConsumerStatefulWidget {
  const MerchantCatalogScreen({super.key});
  @override
  ConsumerState<MerchantCatalogScreen> createState() =>
      _MerchantCatalogScreenState();
}

class _MerchantCatalogScreenState extends ConsumerState<MerchantCatalogScreen> {
  final _searchCtrl = TextEditingController();
  String _statusFilter = ''; // '' = all

  static const _statusColors = <String, Color>{
    'ACTIVE': TaifTokens.ok,
    'DRAFT': TaifTokens.muted,
    'REJECTED': TaifTokens.err,
    'PENDING': TaifTokens.warn,
  };

  @override
  void dispose() {
    _searchCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final storeAsync = ref.watch(activeStoreProvider);
    final profile = ref.watch(profileProvider).valueOrNull;
    final canCreate = profile?.hasPermission('merchant:products:write') ?? false;
    final canDelete =
        profile?.hasPermission('catalog:products:delete') ?? false;
    final canReadOffers =
        profile?.hasPermission('merchant:stores:read') ?? false;
    final canReadCategories =
        profile?.hasPermission('catalog:categories:read') ?? false;
    final l10n = AppLocalizations.of(context);
    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.catalog),
        actions: [
          if (canReadOffers)
            IconButton(
              icon: const Icon(Icons.local_offer_outlined),
              tooltip: l10n.offers,
              onPressed: () => context.push('/merchant/offers'),
            ),
          if (canReadCategories)
            IconButton(
              icon: const Icon(Icons.category),
              tooltip: l10n.categories,
              onPressed: () => context.push('/merchant/categories'),
            ),
          IconButton(
            icon: const Icon(Icons.refresh),
            tooltip: l10n.refreshCatalog,
            onPressed: () => _refreshCatalog(storeAsync.valueOrNull?.id),
          ),
        ],
      ),
      floatingActionButton: storeAsync.maybeWhen(
        data: (store) => store == null || !canCreate
            ? null
            : FloatingActionButton.extended(
                onPressed: () => context.push('/merchant/catalog/new'),
                icon: const Icon(Icons.add),
                label: Text(l10n.newProduct),
                backgroundColor: TaifTokens.brandPrimary,
              ),
        orElse: () => null,
      ),
      body: storeAsync.when(
        skipLoadingOnRefresh: true,
        skipLoadingOnReload: true,
        skipError: true,
        data: (store) {
          if (store == null) {
            return EmptyState(
              title: l10n.noStore,
              description: l10n.catalogNoStoreDescription,
              icon: Icons.storefront_outlined,
            );
          }
          final content = _productList(
            context,
            store.id,
            canCreate,
            canDelete,
          );
          if (!storeAsync.isRefreshing && !storeAsync.hasError) {
            return content;
          }
          return Column(
            children: [
              _catalogReadNotice(
                context,
                storeAsync.isRefreshing
                    ? l10n.refreshingStorefront
                    : l10n.storefrontRefreshFailed(
                        ApiService.errorMessage(storeAsync.error!),
                      ),
                () => ref.invalidate(activeStoreProvider),
              ),
              Expanded(child: content),
            ],
          );
        },
        loading: () => const LoadingSpinner(),
        error: (e, _) => EmptyState(
          title: AppLocalizations.of(context).error,
          description: ApiService.errorMessage(e),
          onAction: () => ref.invalidate(activeStoreProvider),
        ),
      ),
    );
  }

  Future<void> _refreshRead<T>(Future<T> read) async {
    try {
      await read;
    } catch (_) {
      // Independent store/product reads retain their own AsyncValue errors.
    }
  }

  Future<void> _refreshCatalog(String? storeId) async {
    await _refreshRead(ref.refresh(activeStoreProvider.future));
    final currentStoreId =
        ref.read(activeStoreProvider).valueOrNull?.id ?? storeId;
    if (currentStoreId != null) {
      await _refreshRead(
        ref.refresh(storeProductsProvider(currentStoreId).future),
      );
    }
  }

  Future<void> _refreshProducts(String storeId) async {
    await _refreshRead(ref.refresh(storeProductsProvider(storeId).future));
  }

  Widget _catalogReadNotice(
    BuildContext context,
    String message,
    VoidCallback onRetry,
  ) =>
      Container(
        width: double.infinity,
        margin: const EdgeInsets.fromLTRB(12, 8, 12, 0),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: TaifTokens.err.withValues(alpha: 0.06),
          border: Border.all(color: TaifTokens.err.withValues(alpha: 0.3)),
          borderRadius: BorderRadius.circular(TaifTokens.radiusMd),
        ),
        child: Row(
          children: [
            Expanded(
              child: Text(
                message,
                style: const TextStyle(fontSize: 12, color: TaifTokens.err),
              ),
            ),
            TextButton(onPressed: onRetry, child: Text(AppLocalizations.of(context).retry)),
          ],
        ),
      );

  Widget _productList(
      BuildContext context, String storeId, bool canEdit, bool canDelete) {
    final products = ref.watch(storeProductsProvider(storeId));
    return products.when(
      skipLoadingOnRefresh: true,
      skipError: true,
      loading: () => const LoadingSpinner(),
      error: (e, _) => EmptyState(
        title: AppLocalizations.of(context).error,
        description: ApiService.errorMessage(e),
        onAction: () => ref.invalidate(storeProductsProvider(storeId)),
      ),
      data: (list) {
        // Apply search + status filters.
        final query = _searchCtrl.text.toLowerCase();
        final filtered = list.where((p) {
          if (_statusFilter.isNotEmpty && p.status != _statusFilter) {
            return false;
          }
          if (query.isNotEmpty &&
              !p.title.toLowerCase().contains(query) &&
              !(p.titleAr?.toLowerCase().contains(query) ?? false)) {
            return false;
          }
          return true;
        }).toList();

        // Count by status for filter chips.
        final statusCounts = <String, int>{};
        for (final p in list) {
          statusCounts[p.status] = (statusCounts[p.status] ?? 0) + 1;
        }
        final showNotice = products.isRefreshing || products.hasError;
        final children = <Widget>[
          if (showNotice)
            _catalogReadNotice(
              context,
              products.isRefreshing
                  ? AppLocalizations.of(context).refreshingCatalogProducts
                  : AppLocalizations.of(context).catalogProductsRefreshFailed(
                      ApiService.errorMessage(products.error!),
                    ),
              () => ref.invalidate(storeProductsProvider(storeId)),
            ),
          if (list.isEmpty)
            SizedBox(
              height: 320,
              child: EmptyState(
                title: AppLocalizations.of(context).noProducts,
                description: AppLocalizations.of(context).catalogNoProductsDescription,
                icon: Icons.inventory_2_outlined,
              ),
            )
          else ...[
            // Search field.
            TextField(
              controller: _searchCtrl,
              decoration: InputDecoration(
                hintText: AppLocalizations.of(context).searchYourProducts,
                prefixIcon: const Icon(Icons.search, size: 20),
                suffixIcon: query.isNotEmpty
                    ? IconButton(
                        icon: const Icon(Icons.clear, size: 18),
                        onPressed: () {
                          _searchCtrl.clear();
                          setState(() {});
                        },
                      )
                    : null,
                isDense: true,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
              ),
              onChanged: (_) => setState(() {}),
            ),
            const SizedBox(height: 8),
            SizedBox(
              height: 36,
              child: ListView(
                scrollDirection: Axis.horizontal,
                children: [
                  _statusChip(AppLocalizations.of(context).all, list.length, ''),
                  ...statusCounts.entries.map(
                    (e) => _statusChip(
                      _statusLabel(context, e.key),
                      e.value,
                      e.key,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 8),
            Text(
              AppLocalizations.of(context).catalogProductCount(
                filtered.length,
                list.length,
              ),
              style: const TextStyle(fontSize: 12, color: TaifTokens.muted),
            ),
            const SizedBox(height: 8),
            if (filtered.isEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 40),
                child: EmptyState(
                  title: AppLocalizations.of(context).catalogNoMatches,
                  description: AppLocalizations.of(context).catalogTryDifferentSearch,
                  icon: Icons.search_off,
                ),
              )
            else
              ...filtered.map((p) => _buildProductCard(context, p, storeId, canEdit, canDelete)),
          ],
        ];

        return RefreshIndicator(
          onRefresh: () => _refreshProducts(storeId),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(12),
            children: children,
          ),
        );
      },
    );
  }

  String get query => _searchCtrl.text.toLowerCase();

  String _statusLabel(BuildContext context, String status) {
    final l10n = AppLocalizations.of(context);
    return switch (status) {
      'DRAFT' => l10n.catalogStatusDraft,
      'ACTIVE' => l10n.catalogStatusActive,
      'REJECTED' => l10n.catalogStatusRejected,
      'PENDING' => l10n.catalogStatusPending,
      _ => status.replaceAll('_', ' '),
    };
  }

  Widget _statusChip(String label, int count, String status) {
    final isSelected = _statusFilter == status;
    return Padding(
      padding: const EdgeInsets.only(right: 6),
      child: FilterChip(
        label: Text('$label ($count)'),
        selected: isSelected,
        onSelected: (_) => setState(() => _statusFilter = status),
        selectedColor: TaifTokens.brandPrimary.withAlpha(30),
        labelStyle: TextStyle(
          fontSize: 12,
          color: isSelected ? TaifTokens.brandPrimary : TaifTokens.ink,
        ),
      ),
    );
  }

  Widget _buildProductCard(
      BuildContext context, Product p, String storeId, bool canEdit, bool canDelete) {
    final l10n = AppLocalizations.of(context);
    final isArabic = Localizations.localeOf(context).languageCode == 'ar';
    final hasArabicTitle = p.titleAr?.trim().isNotEmpty == true;
    final primaryTitle = isArabic && hasArabicTitle ? p.titleAr! : p.title;
    final secondaryTitle = isArabic ? p.title : (hasArabicTitle ? p.titleAr : null);
    final activeVariants = p.variants.where((v) => v.isActive).length;
    final statusColor = _statusColors[p.status] ?? TaifTokens.muted;
    final hasImage = p.imageUrl != null;

    return Card(
      margin: const EdgeInsets.only(bottom: 8),
      child: InkWell(
        onTap: () => context.push('/merchant/catalog/product/${p.id}'),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Image thumbnail
              Container(
                width: 64,
                height: 64,
                clipBehavior: Clip.antiAlias,
                decoration: BoxDecoration(
                  color: TaifTokens.bg,
                  borderRadius: BorderRadius.circular(8),
                ),
                child: AppNetworkImage(
                  url: hasImage ? p.imageUrl! : null,
                  fit: BoxFit.cover,
                ),
              ),
              const SizedBox(width: 12),
              // Content
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // Title + status
                    Row(children: [
                      Expanded(
                        child: Text(primaryTitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                                fontWeight: FontWeight.w600, fontSize: 14)),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(
                          color: statusColor.withAlpha(20),
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: Text(_statusLabel(context, p.status),
                            style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w600,
                                color: statusColor)),
                      ),
                    ]),
                    if (secondaryTitle != null && secondaryTitle.trim().isNotEmpty)
                      Padding(
                        padding: const EdgeInsets.only(top: 2),
                        child: Text(secondaryTitle,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                                fontSize: 12, color: TaifTokens.muted),
                            textDirection: isArabic ? TextDirection.ltr : TextDirection.rtl),
                      ),
                    const SizedBox(height: 6),
                    // Price + MOQ + variants row
                    Row(children: [
                      // Price
                      Text(
                        p.priceLabel,
                        style: TextStyle(
                          fontWeight: FontWeight.w700,
                          fontSize: 13,
                          color: p.priceFromMinor != null
                              ? TaifTokens.brandPrimary
                              : TaifTokens.muted,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Text(l10n.catalogMoq('${p.moq}'),
                          style: const TextStyle(
                              fontSize: 12, color: TaifTokens.muted)),
                      if (activeVariants > 0) ...[
                        const SizedBox(width: 12),
                        Text(l10n.catalogVariantsCount(activeVariants),
                            style: const TextStyle(
                                fontSize: 12, color: TaifTokens.muted)),
                      ],
                    ]),
                    // Product type badge
                    if (p.productTypeId != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 6, vertical: 1),
                          decoration: BoxDecoration(
                            color: TaifTokens.brandAccent.withAlpha(20),
                            borderRadius: BorderRadius.circular(4),
                          ),
                          child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(Icons.category,
                                    size: 10, color: TaifTokens.brandAccent),
                                SizedBox(width: 3),
                                Text(l10n.typedProduct,
                                    style: TextStyle(
                                        fontSize: 10,
                                        color: TaifTokens.brandAccent,
                                        fontWeight: FontWeight.w500)),
                              ]),
                        ),
                      ),
                  ],
                ),
              ),
              // Actions
              Column(
                children: [
                  if (canEdit) IconButton(
                      icon: const Icon(Icons.edit_outlined,
                          color: TaifTokens.brandPrimary, size: 20),
                      onPressed: () =>
                          context.push('/merchant/catalog/product/${p.id}')),
                  if (canDelete) IconButton(
                      icon: const Icon(Icons.delete_outline,
                          color: TaifTokens.err, size: 20),
                      onPressed: () =>
                          _confirmDelete(context, ref, storeId, p)),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _confirmDelete(
      BuildContext context, WidgetRef ref, String storeId, Product p) async {
    if (ref.read(profileProvider).valueOrNull?.hasPermission('catalog:products:delete') != true) return;
    final isArabic = Localizations.localeOf(context).languageCode == 'ar';
    final displayTitle = isArabic && p.titleAr?.trim().isNotEmpty == true
        ? p.titleAr!
        : p.title;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(AppLocalizations.of(ctx).deleteProduct),
        content: Text(AppLocalizations.of(ctx).catalogDeleteConfirmation(displayTitle)),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(AppLocalizations.of(ctx).cancel)),
          ElevatedButton(
              onPressed: () => Navigator.pop(ctx, true),
              style: ElevatedButton.styleFrom(backgroundColor: TaifTokens.err),
              child: Text(AppLocalizations.of(ctx).catalogDeleteAction)),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await ref.read(apiServiceProvider).deleteProduct(p.id);
      ref.invalidate(storeProductsProvider(storeId));
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text(AppLocalizations.of(context).catalogProductDeleted),
            backgroundColor: TaifTokens.ok));
      }
    } catch (e) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              AppLocalizations.of(context).catalogDeleteFailed(
                ApiService.errorMessage(e),
              ),
            ),
          ),
        );
      }
    }
  }
}
