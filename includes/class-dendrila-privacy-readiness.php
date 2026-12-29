<?php
/**
 * Local, read-only privacy readiness checks. No external calls or new stored data.
 */
if ( ! defined( 'ABSPATH' ) ) { exit; }

final class Dendrila_Privacy_Readiness {
    const RULES_REVIEWED = '2026-12-29';

    // Upstream PHP security-support dates, inclusive, not hosting-vendor patch guarantees.
    public static function php_support( $version, $today ) {
        $ends = array(
            '7.4' => '2022-11-28', '8.0' => '2023-11-26', '8.1' => '2025-12-31',
            '8.2' => '2026-12-31', '8.3' => '2027-12-31', '8.4' => '2028-12-31',
            '8.5' => '2029-12-31', '8.6' => '2030-12-31',
        );
        if ( ! preg_match( '/^(\d+\.\d+)/', $version, $match ) || ! isset( $ends[ $match[1] ] ) ) {
            return array( 'state' => 'unknown', 'end' => '' );
        }
        $end = $ends[ $match[1] ];
        $state = $today > $end ? 'expired' : ( $today >= gmdate( 'Y-m-d', strtotime( $end . ' UTC' ) - 90 * 86400 ) ? 'soon' : 'supported' );
        return array( 'state' => $state, 'end' => $end );
    }

    private static function ini_enabled( $value ) {
        return ! in_array( strtolower( trim( (string) $value ) ), array( '', '0', 'off', 'false', 'no', 'none' ), true );
    }

    public static function environment( $version, $today, $https, $display_errors, $debug_display ) {
        $php = self::php_support( $version, $today );
        $rows = array();
        if ( 'expired' === $php['state'] ) {
            $rows[] = array( 'bad', 'PHP : ' . $version, 'Support de sécurité amont terminé le ' . $php['end'] . '. Vérifiez les correctifs de votre hébergeur et planifiez une migration.' );
        } elseif ( 'soon' === $php['state'] ) {
            $rows[] = array( 'warn', 'PHP : ' . $version, 'Fin du support de sécurité amont le ' . $php['end'] . '. Préparez une migration.' );
        } elseif ( 'supported' === $php['state'] ) {
            $rows[] = array( 'good', 'PHP : ' . $version, 'Branche maintenue en amont jusqu’au ' . $php['end'] . '. Vérifiez aussi l’installation des derniers correctifs.' );
        } else {
            $rows[] = array( 'neutral', 'PHP : ' . $version, 'Calendrier de support non vérifié pour cette branche. Consultez php.net.' );
        }
        $rows[] = $https
            ? array( 'good', 'HTTPS', 'L’URL publique configurée et cette requête d’administration utilisent HTTPS.' )
            : array( 'warn', 'HTTPS', 'L’URL publique configurée ou la requête d’administration n’utilise pas HTTPS. Vérifiez aussi la configuration du proxy.' );
        $rows[] = self::ini_enabled( $display_errors ) || $debug_display
            ? array( 'warn', 'Affichage des erreurs', 'Des erreurs peuvent exposer des informations techniques. Vérifiez display_errors et WP_DEBUG_DISPLAY en production.' )
            : array( 'good', 'Affichage des erreurs', 'Aucun affichage public activé dans les paramètres observés de cette requête.' );
        return $rows;
    }

    // Guidance only: static observations never prove runtime absence or lawful exemption.
    public static function audit_context( $scan ) {
        $items = array();
        $replay = array( 'clarity', 'hotjar', 'fullstory', 'mouseflow', 'smartlook', 'logrocket' );
        $analytics = array( 'matomo', 'plausible', 'google-analytics' );
        foreach ( (array) ( $scan['findings'] ?? array() ) as $finding ) {
            if ( ! is_array( $finding ) || 'disabled' === ( $finding['tracking_state'] ?? '' ) ) { continue; }
            $id = $finding['id'] ?? '';
            if ( in_array( $id, $replay, true ) ) { $items['replay'] = true; }
            if ( in_array( $id, $analytics, true ) || 'Mesure d’audience' === ( $finding['category'] ?? '' ) ) { $items['analytics'] = true; }
        }
        if ( ! empty( $scan['mailing'] ) ) { $items['mail'] = true; }
        if ( ! empty( $scan['generated_at'] ) && empty( $scan['findings'] ) ) { $items['banner_review'] = true; }
        return $items;
    }

    public static function rules() {
        return array(
            array( 'Consentement multi-terminaux', 'Recommandation CNIL — 16 janvier 2026', 'https://www.cnil.fr/fr/cookies-et-autres-traceurs-quelles-conditions-consentir-en-une-fois-pour-plusieurs-appareils' ),
            array( 'Pixels de suivi des courriels', 'Recommandation CNIL — 14 avril 2026', 'https://www.cnil.fr/fr/recommandation-pixel-suivi-courriels' ),
            array( 'Rejeu de session', 'Recommandation CNIL — 5 novembre 2026', 'https://www.cnil.fr/fr/rejeu-de-session-recommandation' ),
            array( 'Mesure d’audience', 'Conditions d’exemption actuelles — CNIL', 'https://www.cnil.fr/fr/cookies-solutions-pour-les-outils-de-mesure-daudience' ),
            array( 'Digital Omnibus', 'Projet en discussion — aucune nouvelle exemption appliquée', 'https://oeil.europarl.europa.eu/oeil/fr/procedure-file?reference=2025%2F0360%28COD%29' ),
        );
    }

    // Compare only like-for-like coverage. Missing pages or a different
    // analysis model cannot be used as evidence that a tracker disappeared.
    public static function scan_comparison( $scan, $previous ) {
        if ( empty( $scan['generated_at'] ) || empty( $previous['generated_at'] ) ) {
            return array( 'state' => 'no_baseline', 'changes' => array() );
        }
        $a = $scan['coverage'] ?? array();
        $b = $previous['coverage'] ?? array();
        $a_urls = array_values( array_unique( (array) ( $a['urls'] ?? array() ) ) );
        $b_urls = array_values( array_unique( (array) ( $b['urls'] ?? array() ) ) );
        sort( $a_urls );
        sort( $b_urls );
        if ( ! $a_urls || $a_urls !== $b_urls || ! isset( $scan['diff'] ) || ! is_array( $scan['diff'] ) || ! empty( $a['errors'] ) || ! empty( $b['errors'] ) ||
            ! empty( $a['page_issues'] ) || ! empty( $b['page_issues'] ) ||
            ( $a['mode'] ?? 'standard' ) !== ( $b['mode'] ?? 'standard' ) ||
            (int) ( $scan['analysis_model_version'] ?? 0 ) !== (int) ( $previous['analysis_model_version'] ?? 0 ) ) {
            return array( 'state' => 'different_coverage', 'changes' => array() );
        }
        $changes = array();
        foreach ( array( 'new', 'resolved', 'changed', 'started', 'stopped' ) as $key ) {
            $entries = array_filter( (array) ( $scan['diff'][$key] ?? array() ), 'is_string' );
            if ( $entries ) { $changes[$key] = array_values( array_unique( $entries ) ); }
        }
        return array( 'state' => $changes ? 'changed' : 'unchanged', 'changes' => $changes );
    }

    public static function render( $scan, $previous = array() ) {
        $rows = self::environment( PHP_VERSION, gmdate( 'Y-m-d' ), is_ssl() && 'https' === wp_parse_url( home_url( '/' ), PHP_URL_SCHEME ), ini_get( 'display_errors' ), defined( 'WP_DEBUG' ) && WP_DEBUG && defined( 'WP_DEBUG_DISPLAY' ) && WP_DEBUG_DISPLAY );
        echo '<section class="ptm-card ptm-readiness-card"><h2>Protection des données : environnement et points de vigilance</h2><p>Contrôles locaux, sans connexion externe ni modification de vos réglages. Ils ne constituent pas une certification.</p>';
        foreach ( $rows as $row ) {
            $labels = array( 'bad' => 'À corriger', 'warn' => 'À vérifier', 'good' => 'Contrôle favorable', 'neutral' => 'Non déterminé' );
            echo '<p><span class="ptm-badge ' . esc_attr( $row[0] ) . '">' . esc_html( $labels[ $row[0] ] ) . '</span> <strong>' . esc_html( $row[1] ) . '</strong> — ' . esc_html( $row[2] ) . '</p>';
        }
        echo '<p><a href="https://www.php.net/supported-versions.php">Calendrier officiel de maintenance PHP</a></p>';
        $comparison = self::scan_comparison( $scan, $previous );
        echo '<h3>Évolution depuis l’analyse précédente</h3>';
        if ( 'no_baseline' === $comparison['state'] ) {
            echo '<p>Deux analyses sont nécessaires pour comparer les résultats.</p>';
        } elseif ( 'different_coverage' === $comparison['state'] ) {
            echo '<p>Les analyses ne couvrent pas exactement les mêmes pages ou présentent des erreurs. Relancez une analyse comparable avant de conclure à un changement.</p>';
        } elseif ( 'unchanged' === $comparison['state'] ) {
            echo '<p>Aucun changement détecté dans les résultats comparables. Cela ne garantit pas l’absence de nouveaux traceurs non reconnus.</p>';
        } else {
            $change_labels = array( 'new' => 'Nouvelles références détectées', 'resolved' => 'Références non retrouvées', 'changed' => 'État ou preuve modifié', 'started' => 'Suivi actif nouvellement confirmé', 'stopped' => 'Suivi actif non confirmé au dernier scan' );
            echo '<ul>';
            foreach ( $comparison['changes'] as $key => $entries ) {
                echo '<li><strong>' . esc_html( $change_labels[$key] ) . ' (' . esc_html( count( $entries ) ) . ') :</strong> ' . esc_html( implode( ', ', array_slice( $entries, 0, 10 ) ) ) . ( count( $entries ) > 10 ? '…' : '' ) . '</li>';
            }
            echo '</ul><p>Une référence non retrouvée ne prouve pas une désactivation effective.</p>';
        }
        echo '<p><a href="' . esc_url( admin_url( 'admin.php?page=pixel-trackers-manager-settings' ) ) . '">Configurer les analyses planifiées</a> · <a href="' . esc_url( admin_url( 'admin.php?page=pixel-trackers-manager-journal' ) ) . '">Consulter le journal</a></p>';
        $context = self::audit_context( $scan );
        if ( $context ) {
            echo '<h3>À vérifier selon votre dernière analyse</h3><ul>';
            if ( isset( $context['replay'] ) ) { echo '<li>Rejeu de session : confirmez l’activation réelle, le consentement avant enregistrement, le masquage des champs, conversations et zones sensibles, la limitation des sessions, leur durée de conservation et les accès aux enregistrements.</li>'; }
            if ( isset( $context['analytics'] ) ) { echo '<li>Mesure d’audience : vérifiez la finalité exclusive de mesure pour l’éditeur, l’absence de réutilisation et de suivi intersites, la minimisation et la durée de conservation. Une signature de service ne démontre pas une exemption.</li>'; }
            if ( isset( $context['mail'] ) ) { echo '<li>Courriels : contrôlez séparément les pixels d’ouverture et liens individualisés, les réglages par campagne, la finalité et la preuve du consentement lorsque requis. Vérifiez que le retrait reste possible sans se désabonner lorsque le suivi est facultatif.</li>'; }
            if ( isset( $context['banner_review'] ) ) { echo '<li>Aucun service dans les résultats enregistrés : avant d’envisager de retirer un bandeau, contrôlez les requêtes réelles, traceurs locaux, services injectés dynamiquement et autres pages. Ce résultat ne prouve pas l’absence de traceurs.</li>'; }
            echo '</ul>';
        }
        echo '<details><summary>Sources réglementaires et état des textes</summary><p>Dernière revue : ' . esc_html( self::RULES_REVIEWED ) . '. Les projets de réforme ne modifient pas les règles actuelles.</p><ul>';
        foreach ( self::rules() as $rule ) {
            echo '<li><a href="' . esc_url( $rule[2] ) . '">' . esc_html( $rule[0] ) . '</a> — ' . esc_html( $rule[1] ) . '</li>';
        }
        echo '</ul></details></section>';
    }
}
