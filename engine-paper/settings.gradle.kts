// msm_paper: MSM's Paper server runtime (ADR 0134). A plain Java build against Paper's published API
// only (D3): no paperweight, no remapping, nothing of Paper or Mojang in the jar. `-Pmc=<version>`
// (default: gradle.properties default_mc) selects versions/<version>.properties in build.gradle.kts.
rootProject.name = "msm_paper"
