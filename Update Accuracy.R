# Recomputes the summary header (element 1) of "All Results.json" from the per-game
# correctLines / totalLines values. Run from the repo root:  Rscript "Update Accuracy.R"
#
# Hardened vs. the original: it validates the file shape, tolerates missing/NA fields,
# refuses to divide by zero, and writes through a temp file so a crash can never leave
# a truncated "All Results.json" behind.
library(jsonlite)

results_path <- "All Results.json"

if (!file.exists(results_path)) {
  stop("Cannot find '", results_path, "'. Run this script from the repository root.")
}

results <- fromJSON(results_path, simplifyVector = FALSE)

if (!is.list(results) || length(results) < 1) {
  stop("'", results_path, "' is empty or not a JSON array; refusing to touch it.")
}

# Element 1 is the summary header; every other element is one day: list(date, games).
days <- results[-1]

as_count <- function(x) {
  if (is.null(x) || length(x) != 1) return(0)
  x <- suppressWarnings(as.numeric(x))
  if (is.na(x)) 0 else x
}

totalCorrectLines <- 0
totalLines <- 0

for (day in days) {
  for (game in day$games) {
    totalCorrectLines <- totalCorrectLines + as_count(game$correctLines)
    totalLines <- totalLines + as_count(game$totalLines)
  }
}

if (totalLines <= 0) {
  stop("No scored lines found in '", results_path, "'; refusing to overwrite the header with 0/0.")
}

results[[1]]$totalCorrectLines <- totalCorrectLines
results[[1]]$totalLines <- totalLines
results[[1]]$accuracy <- paste0(round(100 * (totalCorrectLines / totalLines), digits = 2), "%")

tmp_path <- paste0(results_path, ".tmp")
write_json(results, tmp_path, pretty = TRUE, auto_unbox = TRUE)

# Sanity check the file we just wrote before it replaces the real one.
check <- fromJSON(tmp_path, simplifyVector = FALSE)
if (length(check) != length(results)) {
  file.remove(tmp_path)
  stop("Round-trip check failed; leaving '", results_path, "' untouched.")
}

if (!file.rename(tmp_path, results_path)) {
  file.copy(tmp_path, results_path, overwrite = TRUE)
  file.remove(tmp_path)
}

cat(sprintf("Updated %s: %d / %d lines correct (%s)\n",
            results_path, as.integer(totalCorrectLines), as.integer(totalLines),
            results[[1]]$accuracy))
