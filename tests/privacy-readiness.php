<?php
define( 'ABSPATH', __DIR__ );
require_once __DIR__ . '/../includes/class-dendrila-privacy-readiness.php';
function expect( $condition, $message ) {
    if ( ! $condition ) { throw new RuntimeException( $message ); }
}
$class = 'Dendrila_Privacy_Readiness';
expect( 'soon' === $class::php_support( '8.2.37', '2026-12-29' )['state'], '8.2 approaching end' );
expect( 'soon' === $class::php_support( '8.2.37', '2026-12-31' )['state'], 'inclusive support date' );
expect( 'expired' === $class::php_support( '8.2.37', '2027-01-01' )['state'], '8.2 end' );
expect( 'supported' === $class::php_support( '8.6.1', '2026-12-29' )['state'], '8.6 maintained' );
expect( 'unknown' === $class::php_support( '9.0.0', '2026-12-29' )['state'], 'future unknown, not false assurance' );
$rows = $class::environment( '8.3.38', '2026-12-29', false, 'On', false );
expect( 'warn' === $rows[1][0] && 'warn' === $rows[2][0], 'unsafe environment' );
$rows = $class::environment( '8.3.38', '2026-12-29', true, 'Off', false );
expect( 'good' === $rows[1][0] && 'good' === $rows[2][0], 'safe observations' );
expect( array() === $class::audit_context( array() ), 'no scan is not no tracking' );
expect( isset( $class::audit_context( array( 'generated_at' => '2026-12-29' ) )['banner_review'] ), 'absence only prompts review' );
$items = $class::audit_context( array( 'findings' => array( array( 'id' => 'hotjar', 'tracking_state' => 'potential' ), array( 'id' => 'matomo' ) ), 'mailing' => array( array( 'id' => 'brevo' ) ) ) );
expect( isset( $items['replay'], $items['analytics'], $items['mail'] ), 'contextual findings' );
expect( ! isset( $class::audit_context( array( 'findings' => array( array( 'id' => 'hotjar', 'tracking_state' => 'disabled' ) ) ) )['replay'] ), 'disabled replay' );
expect( false !== strpos( $class::rules()[4][1], 'Projet' ), 'draft not applied' );
echo "Privacy readiness tests: PASS\n";
