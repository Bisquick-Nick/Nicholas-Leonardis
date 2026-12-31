// ============================================================
// Portfolio scripts: header hide/show, smooth scroll, contact form
// ============================================================
document.addEventListener("DOMContentLoaded", () => {
  const header = document.getElementById("mainHeader");

  // ---- Header hide on scroll down / show on scroll up ----
  let lastScrollTop = window.pageYOffset || document.documentElement.scrollTop;
  window.addEventListener("scroll", () => {
    if (!header) return;
    const currentScrollTop = window.pageYOffset || document.documentElement.scrollTop;
    header.classList.toggle("hidden", currentScrollTop > lastScrollTop && currentScrollTop > 100);
    lastScrollTop = currentScrollTop <= 0 ? 0 : currentScrollTop;
  }, { passive: true });

  // ---- Smooth scroll for in-page anchors ----
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener("click", function (e) {
      const target = document.querySelector(this.getAttribute("href"));
      if (target) {
        e.preventDefault();
        target.scrollIntoView({ behavior: "smooth" });
      }
    });
  });

  // ---- Contact form (FormSubmit.co) ----
  const form = document.getElementById("contactForm");
  if (form) {
    const statusEl = document.getElementById("formStatus");
    const submitBtn = form.querySelector('button[type="submit"]');

    form.addEventListener("submit", async function (e) {
      e.preventDefault();

      const name = (form.elements.name.value || "").trim();
      const email = (form.elements.email.value || "").trim();
      const message = (form.elements.message.value || "").trim();

      if (!name || !email || !message) {
        statusEl.textContent = "Please fill in all fields.";
        statusEl.className = "form-status error";
        return;
      }

      submitBtn.disabled = true;
      submitBtn.textContent = "Sending...";
      statusEl.textContent = "";
      statusEl.className = "form-status";

      try {
        const response = await fetch("https://formsubmit.co/ajax/nickyleonardis2@gmail.com", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ name, email, message, _subject: "New message from your portfolio site" }),
        });

        if (response.ok) {
          statusEl.textContent = `Thanks, ${name}! Your message has been sent — I'll get back to you at ${email}.`;
          statusEl.className = "form-status success";
          form.reset();
        } else {
          throw new Error("Server responded with " + response.status);
        }
      } catch (err) {
        // Fallback: open the user's email client with everything pre-filled.
        const subject = encodeURIComponent("Portfolio contact from " + name);
        const body = encodeURIComponent(message + "\n\n— " + name + " (" + email + ")");
        window.location.href = "mailto:nickyleonardis2@gmail.com?subject=" + subject + "&body=" + body;
        statusEl.textContent = "Something went wrong sending directly — your email app should open instead.";
        statusEl.className = "form-status error";
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = "Send Message";
      }
    });
  }
});