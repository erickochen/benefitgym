declare namespace App {
	interface Locals {
		/** The inline scripts this render reported for the policy of the page. */
		scripts?: Set<string>;
		/** This render carries inline event handlers of another party. */
		handlers?: boolean;
	}
}
