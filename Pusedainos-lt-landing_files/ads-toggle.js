(function () {
    var key = "pd-ads";
    var btn = document.querySelector(".pd-ad-toggle");
    var on = false;
    try { on = localStorage.getItem(key) === "1"; } catch (e) {}

    function apply(next) {
        on = next;
        document.body.classList.toggle("pd-ads-on", on);
        if (!btn) return;
        btn.setAttribute("aria-pressed", on ? "true" : "false");
        btn.setAttribute("aria-label", on ? "Išjungti šonines reklamas" : "Įjungti šonines reklamas");
    }

    apply(on);
    if (!btn) return;
    btn.addEventListener("click", function () {
        apply(!on);
        try { localStorage.setItem(key, on ? "1" : "0"); } catch (e) {}
    });
})();
