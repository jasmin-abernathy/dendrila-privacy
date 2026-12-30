<?php
// Render the real consent banner outside WordPress for Chromium layout/interaction tests.
define( 'ABSPATH', __DIR__ );
function add_action() {}
function add_filter() {}
function current_user_can() { return false; }
function is_admin() { return false; }
function wp_doing_ajax() { return false; }
function sanitize_text_field( $value ) { return trim( strip_tags( $value ) ); }
function wp_unslash( $value ) { return stripslashes( $value ); }
function sanitize_key( $value ) { return strtolower( preg_replace( '/[^a-z0-9_-]/i', '', $value ) ); }
function esc_attr( $value ) { return htmlspecialchars( $value, ENT_QUOTES, 'UTF-8' ); }
class BannerFixture {
    public function public_settings() {
        return array( 'consent_enabled' => true, 'consent_style' => 'neutral', 'consent_layout' => isset( $GLOBALS['argv'][1] ) && 'card' === $GLOBALS['argv'][1] ? 'card' : 'bar' );
    }
    public function public_scan() { return array(); }
}
require __DIR__ . '/../includes/class-pixel-trackers-manager-consent.php';
Pixel_Trackers_Manager_Consent::instance( new BannerFixture() )->render_banner();
