import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/theme.dart';
import '../../l10n/app_localizations.dart';
import '../../models/models.dart';
import '../../providers/providers.dart';
import '../../services/api_service.dart';
import '../../widgets/app_widgets.dart';
import '../../widgets/common_widgets.dart';
import '../../widgets/trend_chart.dart';

/// Offer detail screen — shows full offer information enriched with analytics,
/// plus lifecycle action buttons (propose, withdraw, update pricing).
///
/// Route: `/merchant/offers/:id`. Receives [offerId] as a path parameter.
class OfferDetailScreen extends ConsumerStatefulWidget {
  final String offerId;
  const OfferDetailScreen({super.key, required this.offerId});
  @override
  ConsumerState<OfferDetailScreen> createState() => _OfferDetailScreenState();
}

class _OfferDetailScreenState extends ConsumerState<OfferDetailScreen> {
  AppLocalizations get l10n => AppLocalizations.of(context);
  bool _busy = false;
  String _trendGranularity = 'day';
  int _trendDays = 30;
  String _trendMetric = 'revenue';

  @override
  Widget build(BuildContext context) {
    final offerAsync = ref.watch(merchantOfferDetailProvider(widget.offerId));
    final analyticsAsync = ref.watch(merchantOfferAnalyticsProvider);
    final canWriteOffers = ref.watch(profileProvider).valueOrNull
            ?.hasPermission('catalog:offers:write') ??
        false;

    return Scaffold(
      appBar: AppBar(
        title: Text(l10n.offerDetailTitle),
        actions: [
          IconButton(
            tooltip: l10n.refreshOffer,
            icon: const Icon(Icons.refresh),
            onPressed: _refreshOffer,
          ),
        ],
      ),
      body: offerAsync.when(
        skipLoadingOnRefresh: true,
        skipLoadingOnReload: true,
        skipError: true,
        loading: () => const LoadingSpinner(),
        error: (e, _) => AppErrorState(
          title: l10n.offerCouldNotLoad,
          message: ApiService.errorMessage(e),
          onRetry: () => ref.invalidate(
            merchantOfferDetailProvider(widget.offerId),
          ),
        ),
        data: (offer) {
          final analytics = _analyticsFor(
            analyticsAsync.valueOrNull,
            offer.id,
          );
          return RefreshIndicator(
            onRefresh: _refreshOffer,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
              children: [
                if (offerAsync.isRefreshing || offerAsync.hasError)
                  _readNotice(
                    offerAsync.isRefreshing
                        ? l10n.offerRefreshing
                        : l10n.offerRefreshFailed(ApiService.errorMessage(offerAsync.error!)),
                    () => ref.invalidate(
                      merchantOfferDetailProvider(widget.offerId),
                    ),
                  ),
                // Status + product header
                _header(offer, analytics),
                const SizedBox(height: 16),

                // Pricing card
                _pricingCard(offer),
                const SizedBox(height: 12),

                // Commercial terms
                _termsCard(offer),
                const SizedBox(height: 12),

                // Analytics card
                _analyticsStateCard(offer, analyticsAsync),
                const SizedBox(height: 12),

                // Trend chart
                _trendCard(offer),
                const SizedBox(height: 12),

                // Lifecycle metadata
                _lifecycleCard(offer),
                const SizedBox(height: 16),

                // Action buttons
                _actionBar(offer, canWriteOffers),
              ],
            ),
          );
        },
      ),
    );
  }

  Future<void> _refreshRead<T>(Future<T> read) async {
    try {
      await read;
    } catch (_) {
      // Offer and analytics are independent reads; preserve each provider's
      // last successful value when one source is unavailable.
    }
  }

  Future<void> _refreshOffer() async {
    await Future.wait<void>([
      _refreshRead(
        ref.refresh(merchantOfferDetailProvider(widget.offerId).future),
      ),
      _refreshRead(ref.refresh(merchantOfferAnalyticsProvider.future)),
      _refreshRead(
        ref.refresh(merchantOfferTrendProvider((
          offerId: widget.offerId,
          granularity: _trendGranularity,
          days: _trendDays,
        )).future),
      ),
    ]);
  }

  OfferAnalyticsRow? _analyticsFor(
    List<OfferAnalyticsRow>? rows,
    String offerId,
  ) {
    if (rows == null) return null;
    for (final row in rows) {
      if (row.offerId == offerId) return row;
    }
    return null;
  }

  Widget _readNotice(String message, VoidCallback onRetry) => Container(
        width: double.infinity,
        margin: const EdgeInsets.only(bottom: 12),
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
            TextButton(onPressed: onRetry, child: Text(l10n.retry)),
          ],
        ),
      );

  // ── Header ──────────────────────────────────────────────────────

  Widget _header(MerchantOffer offer, OfferAnalyticsRow? analytics) {
    final productName = analytics?.productTitle;
    final variantInfo = analytics?.variantTitle ?? analytics?.variantSku;
    return Container(
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: TaifTokens.surface,
        borderRadius: BorderRadius.circular(TaifTokens.radiusMd),
        border: Border.all(color: TaifTokens.line),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            StatusBadge(offer.status),
            const Spacer(),
            if (offer.isAvailable)
              const _AvailabilityTag(available: true)
            else
              const _AvailabilityTag(available: false),
          ]),
          const SizedBox(height: 10),
          Text(
            productName ?? l10n.offerProductFallback(offer.productId.substring(0, 8)),
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
          ),
          if (variantInfo != null) ...[
            const SizedBox(height: 4),
            Text(variantInfo,
                style: const TextStyle(fontSize: 13, color: TaifTokens.muted)),
          ],
          const SizedBox(height: 6),
          Text(l10n.offerId(offer.id),
              style: const TextStyle(
                  fontSize: 11,
                  color: TaifTokens.muted,
                  fontFamily: 'monospace')),
        ],
      ),
    );
  }

  // ── Pricing ─────────────────────────────────────────────────────

  Widget _pricingCard(MerchantOffer offer) {
    final hasBase = offer.basePriceMinor != null;
    final hasCompare =
        offer.compareAtPriceMinor != null && offer.compareAtPriceMinor! > 0;
    final hasDiscount = hasBase &&
        hasCompare &&
        offer.compareAtPriceMinor! > offer.basePriceMinor!;

    return _sectionCard(
      title: l10n.offerPricing,
      icon: Icons.attach_money,
      children: [
        if (hasBase)
          _row(l10n.basePrice, formatMinor(offer.basePriceMinor!, offer.currency),
              valueStyle: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w700,
                  color: TaifTokens.brandPrimary)),
        if (!hasBase)
          _row(l10n.basePrice, l10n.notSet,
              valueStyle:
                  const TextStyle(fontSize: 14, color: TaifTokens.muted)),
        if (hasCompare)
          _row(
            l10n.offerCompareAt,
            formatMinor(offer.compareAtPriceMinor!, offer.currency),
            valueStyle: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w600,
              color: hasDiscount ? TaifTokens.ok : TaifTokens.ink,
              decoration: hasDiscount ? TextDecoration.lineThrough : null,
            ),
          ),
        if (hasDiscount)
          Padding(
            padding: const EdgeInsets.only(top: 4),
            child: Text(
              l10n.offerDiscountedFrom(formatMinor(offer.compareAtPriceMinor!, offer.currency)),
              style: const TextStyle(
                  fontSize: 12,
                  color: TaifTokens.ok,
                  fontStyle: FontStyle.italic),
            ),
          ),
        _row(l10n.currencyLabel, offer.currency),
      ],
    );
  }

  // ── Commercial Terms ────────────────────────────────────────────

  Widget _termsCard(MerchantOffer offer) => _sectionCard(
        title: l10n.offerCommercialTerms,
        icon: Icons.handshake_outlined,
        children: [
          _row(l10n.moqLabel, '${offer.moq}'),
          if (offer.orderIncrement != null)
            _row(l10n.offerOrderIncrement, '${offer.orderIncrement}'),
          if (offer.leadTimeDays != null)
            _row(l10n.offerLeadTime, l10n.offerLeadTimeValue(offer.leadTimeDays!)),
          if (offer.warehouseId != null)
            _row(l10n.offerWarehouse, offer.warehouseId!.substring(0, 8)),
          if (offer.priceListId != null)
            ListTile(
              contentPadding: EdgeInsets.zero,
              leading: const Icon(Icons.price_change_outlined, color: TaifTokens.info),
              title: Text(l10n.offerManageLinkedPriceList),
              subtitle: Text(offer.priceListId!.substring(0, 8)),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => context.push('/merchant/pricing/${offer.priceListId}'),
            ),
          if (offer.externalRef != null)
            _row(l10n.offerExternalReference, offer.externalRef!),
        ],
      );

  // ── Analytics ───────────────────────────────────────────────────

  Widget _analyticsStateCard(
      MerchantOffer offer, AsyncValue<List<OfferAnalyticsRow>> analyticsAsync) {
    return analyticsAsync.when(
      skipLoadingOnRefresh: true,
      skipError: true,
      loading: () => _sectionCard(
        title: l10n.offerPerformance,
        icon: Icons.analytics_outlined,
        children: const [
          Padding(
            padding: EdgeInsets.symmetric(vertical: 8),
            child: Center(
              child: CircularProgressIndicator(strokeWidth: 2),
            ),
          ),
        ],
      ),
      error: (error, _) => _sectionCard(
        title: l10n.offerPerformance,
        icon: Icons.analytics_outlined,
        children: [
          const Text(
            l10n.offerPerformanceUnavailable,
            style: TextStyle(fontSize: 13, color: TaifTokens.muted),
          ),
          Align(
            alignment: Alignment.centerLeft,
            child: TextButton.icon(
              onPressed: () => ref.invalidate(merchantOfferAnalyticsProvider),
              icon: const Icon(Icons.refresh, size: 16),
              label: Text(l10n.offerRetryPerformance),
            ),
          ),
        ],
      ),
      data: (rows) {
        OfferAnalyticsRow? analytics;
        for (final row in rows) {
          if (row.offerId == offer.id) {
            analytics = row;
            break;
          }
        }
        if (analytics == null) {
          return _sectionCard(
            title: l10n.offerPerformance,
            icon: Icons.analytics_outlined,
            children: [
              const Text(
                l10n.offerPerformanceRecordMissing,
                style: TextStyle(fontSize: 13, color: TaifTokens.muted),
              ),
              TextButton.icon(
                onPressed: () => ref.invalidate(merchantOfferAnalyticsProvider),
                icon: const Icon(Icons.refresh, size: 16),
                label: Text(l10n.offerRetryPerformance),
              ),
            ],
          );
        }
        final card = _analyticsCard(offer, analytics);
        if (!analyticsAsync.isRefreshing && !analyticsAsync.hasError) {
          return card;
        }
        return Column(
          children: [
            _readNotice(
              analyticsAsync.isRefreshing
                  ? l10n.offerRefreshingPerformance
                  : l10n.offerPerformanceRefreshFailed(ApiService.errorMessage(analyticsAsync.error!)),
              () => ref.invalidate(merchantOfferAnalyticsProvider),
            ),
            card,
          ],
        );
      },
    );
  }

  Widget _analyticsCard(MerchantOffer offer, OfferAnalyticsRow? analytics) {
    final orders = analytics?.ordersCount ?? 0;
    final units = analytics?.unitsSold ?? 0;
    final revenue = analytics?.revenueMinor ?? 0;
    final hasData = orders > 0 || units > 0 || revenue > 0;

    return _sectionCard(
      title: l10n.offerPerformance,
      icon: Icons.analytics_outlined,
      children: [
        if (!hasData)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 8),
            child: Text(l10n.offerNoSalesData,
                style: TextStyle(fontSize: 13, color: TaifTokens.muted)),
          ),
        if (hasData) ...[
          _analyticsRow(
              Icons.shopping_cart, '$orders', l10n.orders, TaifTokens.info),
          const SizedBox(height: 8),
          _analyticsRow(
              Icons.inventory_2, '$units', l10n.offerUnitsSold, TaifTokens.ok),
          const SizedBox(height: 8),
          _analyticsRow(Icons.trending_up, formatMinor(revenue, offer.currency),
              l10n.revenue, TaifTokens.brandPrimary),
        ],
      ],
    );
  }

  // ── Trend Chart ─────────────────────────────────────────────────

  Widget _trendCard(MerchantOffer offer) {
    final trendAsync = ref.watch(merchantOfferTrendProvider((
      offerId: offer.id,
      granularity: _trendGranularity,
      days: _trendDays,
    )));

    return _sectionCard(
      title: l10n.offerTrend,
      icon: Icons.show_chart,
      children: [
        // Granularity + range selectors
        Row(children: [
          _segmented(_trendGranularity, 'day', l10n.offerDay),
          const SizedBox(width: 4),
          _segmented(_trendGranularity, 'week', l10n.offerWeek),
          const SizedBox(width: 12),
          _segmentedDays(30),
          const SizedBox(width: 4),
          _segmentedDays(90),
        ]),
        const SizedBox(height: 12),
        // Metric selector
        Row(children: [
          _metricChip('orders', l10n.orders),
          const SizedBox(width: 4),
          _metricChip('units', l10n.offerUnits),
          const SizedBox(width: 4),
          _metricChip('revenue', l10n.revenue),
        ]),
        const SizedBox(height: 12),
        // Chart
        trendAsync.when(
          skipLoadingOnRefresh: true,
          skipError: true,
          loading: () => const SizedBox(
            height: 160,
            child: Center(child: CircularProgressIndicator(strokeWidth: 2)),
          ),
          error: (e, _) => Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                l10n.offerTrendUnavailable(ApiService.errorMessage(e)),
                style: const TextStyle(fontSize: 13, color: TaifTokens.muted),
              ),
              TextButton.icon(
                onPressed: () => ref.invalidate(merchantOfferTrendProvider((
                  offerId: offer.id,
                  granularity: _trendGranularity,
                  days: _trendDays,
                ))),
                icon: const Icon(Icons.refresh, size: 16),
                label: Text(l10n.offerRetryTrend),
              ),
            ],
          ),
          data: (points) {
            final chart = TrendChart(
              points: points,
              metric: _trendMetric,
              currency: offer.currency,
            );
            if (!trendAsync.isRefreshing && !trendAsync.hasError) {
              return chart;
            }
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _readNotice(
                  trendAsync.isRefreshing
                      ? l10n.offerRefreshingTrend
                      : l10n.offerTrendRefreshFailed(ApiService.errorMessage(trendAsync.error!)),
                  () => ref.invalidate(merchantOfferTrendProvider((
                    offerId: offer.id,
                    granularity: _trendGranularity,
                    days: _trendDays,
                  ))),
                ),
                chart,
              ],
            );
          },
        ),
      ],
    );
  }

  Widget _segmented(String current, String value, String label) {
    final active = current == value;
    return GestureDetector(
      onTap: () => setState(() => _trendGranularity = value),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(
          color: active ? TaifTokens.brandPrimary : TaifTokens.surface,
          borderRadius: BorderRadius.circular(TaifTokens.radiusSm),
          border: Border.all(
              color: active ? TaifTokens.brandPrimary : TaifTokens.line),
        ),
        child: Text(label,
            style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: active ? Colors.white : TaifTokens.ink)),
      ),
    );
  }

  Widget _segmentedDays(int days) {
    final active = _trendDays == days;
    return GestureDetector(
      onTap: () => setState(() => _trendDays = days),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(
          color: active ? TaifTokens.brandPrimary : TaifTokens.surface,
          borderRadius: BorderRadius.circular(TaifTokens.radiusSm),
          border: Border.all(
              color: active ? TaifTokens.brandPrimary : TaifTokens.line),
        ),
        child: Text(l10n.offerTrendDays(days),
            style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: active ? Colors.white : TaifTokens.ink)),
      ),
    );
  }

  Widget _metricChip(String value, String label) {
    final active = _trendMetric == value;
    return GestureDetector(
      onTap: () => setState(() => _trendMetric = value),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
        decoration: BoxDecoration(
          color: active
              ? TaifTokens.brandPrimary.withValues(alpha: 0.1)
              : TaifTokens.surface,
          borderRadius: BorderRadius.circular(TaifTokens.radiusSm),
          border: Border.all(
              color: active ? TaifTokens.brandPrimary : TaifTokens.line),
        ),
        child: Text(label,
            style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: active ? TaifTokens.brandPrimary : TaifTokens.ink)),
      ),
    );
  }

  Widget _analyticsRow(
          IconData icon, String value, String label, Color color) =>
      Row(children: [
        Icon(icon, size: 18, color: color),
        const SizedBox(width: 8),
        Expanded(
          child: Text(label,
              style: const TextStyle(fontSize: 13, color: TaifTokens.muted)),
        ),
        Text(value,
            style: TextStyle(
                fontSize: 15, fontWeight: FontWeight.w700, color: color)),
      ]);

  // ── Lifecycle Metadata ──────────────────────────────────────────

  Widget _lifecycleCard(MerchantOffer offer) {
    final rows = <Widget>[
      _row(l10n.offerCreatedAt, _fmtDate(offer.createdAt)),
      _row(l10n.offerUpdatedAt, _fmtDate(offer.updatedAt)),
    ];
    if (offer.proposedBy != null) {
      rows.add(_row(l10n.offerProposedBy, offer.proposedBy!.substring(0, 8)));
    }
    if (offer.reviewedBy != null) {
      rows.add(_row(l10n.offerReviewedBy, offer.reviewedBy!.substring(0, 8)));
    }
    if (offer.reviewedAt != null) {
      rows.add(_row(l10n.offerReviewedAt, _fmtDate(offer.reviewedAt)));
    }
    if (offer.activatedAt != null) {
      rows.add(_row(l10n.offerActivatedAt, _fmtDate(offer.activatedAt)));
    }
    if (offer.rejectionReason != null) {
      rows.add(Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: TaifTokens.err.withValues(alpha: 0.06),
            borderRadius: BorderRadius.circular(TaifTokens.radiusSm),
            border: Border.all(color: TaifTokens.err.withValues(alpha: 0.2)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(l10n.offerRejectionReason,
                  style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: TaifTokens.err)),
              const SizedBox(height: 4),
              Text(offer.rejectionReason!,
                  style: const TextStyle(fontSize: 13)),
            ],
          ),
        ),
      ));
    }
    return _sectionCard(
      title: l10n.offerLifecycle,
      icon: Icons.history,
      children: rows,
    );
  }

  // ── Action Bar ──────────────────────────────────────────────────

  Widget _actionBar(MerchantOffer offer, bool canWriteOffers) {
    if (!canWriteOffers) {
      return const Padding(
        padding: EdgeInsets.all(12),
        child: Text(
          l10n.offerReadOnlyPermission,
          style: TextStyle(fontSize: 12, color: TaifTokens.muted),
        ),
      );
    }
    final actions = <Widget>[];

    if (offer.canPropose) {
      actions.add(AppButton(
        label: l10n.offerProposeForApproval,
        icon: Icons.send,
        variant: AppButtonVariant.primary,
        expanded: true,
        loading: _busy,
        onPressed: _busy ? null : () => _propose(offer),
      ));
    }

    if (offer.canWithdraw) {
      actions.add(const SizedBox(height: 8));
      actions.add(AppButton(
        label: l10n.offerWithdraw,
        icon: Icons.cancel_outlined,
        variant: AppButtonVariant.danger,
        expanded: true,
        loading: _busy,
        onPressed: _busy ? null : () => _withdraw(offer),
      ));
    }

    if (offer.canUpdatePricing) {
      actions.add(const SizedBox(height: 8));
      actions.add(AppButton(
        label: l10n.offerUpdatePricing,
        icon: Icons.edit,
        variant: AppButtonVariant.secondary,
        expanded: true,
        loading: _busy,
        onPressed: _busy ? null : () => _updatePricing(offer),
      ));
    }

    if (actions.isEmpty) {
      return Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: TaifTokens.muted.withValues(alpha: 0.06),
          borderRadius: BorderRadius.circular(TaifTokens.radiusMd),
        ),
        child: const Center(
          child: Text(l10n.offerNoActions,
              style: TextStyle(fontSize: 13, color: TaifTokens.muted)),
        ),
      );
    }

    return Column(children: actions);
  }

  // ── Actions ─────────────────────────────────────────────────────

  Future<void> _propose(MerchantOffer offer) async {
    if (ref.read(profileProvider).valueOrNull?.hasPermission('catalog:offers:write') != true) return;
    final confirmed = await _confirmDialog(
      title: l10n.offerProposeTitle,
      message:
          l10n.offerProposeConfirmation,
      confirmLabel: l10n.offerPropose,
      confirmColor: TaifTokens.brandPrimary,
    );
    if (!confirmed) return;
    _setBusy(true);
    try {
      await ref.read(apiServiceProvider).proposeOffer(offer.id);
      ref.invalidate(merchantOfferDetailProvider(widget.offerId));
      ref.invalidate(merchantOffersProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.offerProposedSuccess)),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(ApiService.errorMessage(e))),
        );
      }
    } finally {
      _setBusy(false);
    }
  }

  Future<void> _withdraw(MerchantOffer offer) async {
    if (ref.read(profileProvider).valueOrNull?.hasPermission('catalog:offers:write') != true) return;
    final confirmed = await _confirmDialog(
      title: l10n.offerWithdrawTitle,
      message:
          l10n.offerWithdrawConfirmation,
      confirmLabel: l10n.offerWithdraw,
      confirmColor: TaifTokens.err,
    );
    if (!confirmed) return;
    _setBusy(true);
    try {
      await ref.read(apiServiceProvider).withdrawOffer(offer.id);
      ref.invalidate(merchantOfferDetailProvider(widget.offerId));
      ref.invalidate(merchantOffersProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.offerWithdrawnSuccess)),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(ApiService.errorMessage(e))),
        );
      }
    } finally {
      _setBusy(false);
    }
  }

  Future<void> _updatePricing(MerchantOffer offer) async {
    if (ref.read(profileProvider).valueOrNull?.hasPermission('catalog:offers:write') != true) return;
    // Navigate to pricing update form (Phase 5 will provide the full form).
    // For now, show a simple dialog with the key pricing fields.
    final priceCtrl = TextEditingController(
      text: offer.basePriceMinor != null
          ? (offer.basePriceMinor! / 100).toStringAsFixed(2)
          : '',
    );
    final moqCtrl = TextEditingController(text: '${offer.moq}');
    final leadCtrl = TextEditingController(
      text: offer.leadTimeDays?.toString() ?? '',
    );

    final result = await showDialog<Map<String, dynamic>>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(l10n.offerUpdatePricing),
        content: SingleChildScrollView(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            TextField(
              controller: priceCtrl,
              decoration: const InputDecoration(
                labelText: l10n.basePrice,
                hintText: '0.00',
                prefixText: '',
              ),
              keyboardType:
                  const TextInputType.numberWithOptions(decimal: true),
            ),
            const SizedBox(height: 12),
            TextField(
              controller: moqCtrl,
              decoration: InputDecoration(labelText: l10n.moqLabel),
              keyboardType: TextInputType.number,
            ),
            const SizedBox(height: 12),
            TextField(
              controller: leadCtrl,
              decoration: InputDecoration(labelText: l10n.offerLeadTime),
              keyboardType: TextInputType.number,
            ),
          ]),
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx), child: Text(l10n.cancel)),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, {
              'price': priceCtrl.text,
              'moq': moqCtrl.text,
              'lead': leadCtrl.text,
            }),
            style: ElevatedButton.styleFrom(
                backgroundColor: TaifTokens.brandPrimary),
            child: Text(l10n.save),
          ),
        ],
      ),
    );

    if (result == null) return;

    final newPrice = double.tryParse(result['price'] ?? '');
    final newMoq = int.tryParse(result['moq'] ?? '');
    final newLead = int.tryParse(result['lead'] ?? '');

    _setBusy(true);
    try {
      await ref.read(apiServiceProvider).updateOfferPricing(
            offer.id,
            basePriceMinor: newPrice != null ? (newPrice * 100).round() : null,
            moq: newMoq,
            leadTimeDays: newLead,
          );
      ref.invalidate(merchantOfferDetailProvider(widget.offerId));
      ref.invalidate(merchantOffersProvider);
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(l10n.offerPricingUpdated)),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(ApiService.errorMessage(e))),
        );
      }
    } finally {
      _setBusy(false);
    }
  }

  Future<bool> _confirmDialog({
    required String title,
    required String message,
    required String confirmLabel,
    required Color confirmColor,
  }) async {
    final result = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: Text(message),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: Text(l10n.cancel)),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(backgroundColor: confirmColor),
            child: Text(confirmLabel),
          ),
        ],
      ),
    );
    return result ?? false;
  }

  void _setBusy(bool v) => setState(() => _busy = v);

  // ── Helpers ─────────────────────────────────────────────────────

  Widget _sectionCard({
    required String title,
    required IconData icon,
    required List<Widget> children,
  }) =>
      Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: TaifTokens.surface,
          borderRadius: BorderRadius.circular(TaifTokens.radiusMd),
          border: Border.all(color: TaifTokens.line),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(children: [
              Icon(icon, size: 16, color: TaifTokens.muted),
              const SizedBox(width: 6),
              Text(title.toUpperCase(),
                  style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: TaifTokens.muted,
                      letterSpacing: 0.4)),
            ]),
            const SizedBox(height: 12),
            ...children,
          ],
        ),
      );

  Widget _row(String label, String value, {TextStyle? valueStyle}) => Padding(
        padding: const EdgeInsets.only(bottom: 8),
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
                style: valueStyle ??
                    const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
          ),
        ]),
      );

  String _fmtDate(String? iso) {
    if (iso == null || iso.isEmpty) return '—';
    final d = DateTime.tryParse(iso);
    if (d == null) return iso.length >= 10 ? iso.substring(0, 10) : iso;
    return '${d.year.toString().padLeft(4, '0')}-'
        '${d.month.toString().padLeft(2, '0')}-'
        '${d.day.toString().padLeft(2, '0')}';
  }
}

/// Small availability indicator shown in the offer header.
class _AvailabilityTag extends StatelessWidget {
  final bool available;
  const _AvailabilityTag({required this.available});

  @override
  Widget build(BuildContext context) {
    final l10n = AppLocalizations.of(context);
    return Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(
          color: available
              ? TaifTokens.ok.withValues(alpha: 0.1)
              : TaifTokens.muted.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(10),
        ),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(
            available ? Icons.check_circle : Icons.pause_circle,
            size: 12,
            color: available ? TaifTokens.ok : TaifTokens.muted,
          ),
          const SizedBox(width: 4),
          Text(available ? l10n.offerAvailable : l10n.offerUnavailable,
              style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: available ? TaifTokens.ok : TaifTokens.muted)),
        ]),
      );
  }
}
